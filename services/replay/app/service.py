from datetime import UTC, date, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import select

from backend.db.models import (
    ReplayAchievement,
    ReplayOrder,
    ReplaySession,
    ReplayTrade,
    User,
)
from backend.db.repository import StoredPriceRecord, get_price_history
from backend.db.session import database_enabled, session_scope
from backend.observability import emit_application_metric, log_event
from services.data_collection.app.schemas import DataSourceRequest
from services.data_collection.app.service import collect_data

from .schemas import (
    AnalyticsSummary,
    Badge,
    Candle,
    PositionState,
    ProgressionState,
    ReplayAchievementView,
    ReplayControlsRequest,
    ReplayOrderCancelRequest,
    ReplayProgressionResponse,
    ReplaySessionState,
    ReplaySummary,
    ReplayTradeRequest,
    RealismSettings,
    RiskSettings,
    StartSessionRequest,
)

MIN_REQUIRED_CANDLES = 30
INITIAL_VISIBLE_CANDLES = 60
MAX_VISIBLE_CANDLES = 90
FUTURE_BUFFER_CANDLES = 20


def _require_database() -> None:
    if not database_enabled():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Playground requires a configured database.",
        )


def _to_candle(row: StoredPriceRecord) -> Candle:
    return Candle(
        date=row.date,
        open=float(row.open),
        high=float(row.high),
        low=float(row.low),
        close=float(row.close),
        volume=int(row.volume),
    )


def _load_candles(asset: str) -> list[Candle]:
    symbol = asset.strip().upper()
    cached_rows = get_price_history(symbol)
    candles = [_to_candle(row) for row in cached_rows]

    if len(candles) >= MIN_REQUIRED_CANDLES:
        return candles[-180:]

    end_date = date.today()
    start_date = end_date - timedelta(days=365)
    collected = collect_data(
        DataSourceRequest(
            source="yfinance",
            symbol=symbol,
            start_date=start_date.isoformat(),
            end_date=end_date.isoformat(),
        )
    )
    fetched = [
        Candle(
            date=point.date,
            open=float(point.open),
            high=float(point.high),
            low=float(point.low),
            close=float(point.close),
            volume=int(point.volume),
        )
        for point in collected
    ]
    if fetched:
        return fetched[-180:]

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"No historical candles are available for {symbol}.",
    )


def _assert_session_state(replay_session: ReplaySession, allowed: set[str]) -> None:
    if replay_session.status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Session is {replay_session.status} and cannot perform this action.",
        )


def _normalize_watchlist(asset: str, watchlist: list[str]) -> list[str]:
    normalized = [asset.strip().upper()]
    for symbol in watchlist:
        clean = symbol.strip().upper()
        if clean and clean not in normalized:
            normalized.append(clean)
        if len(normalized) >= 8:
            break
    return normalized


def _decode_watchlist(stored: str) -> list[str]:
    items = [item.strip().upper() for item in stored.split(",") if item.strip()]
    return items or ["AAPL"]


def _encode_watchlist(watchlist: list[str]) -> str:
    return (
        ",".join(_normalize_watchlist(watchlist[0], watchlist[1:]))
        if watchlist
        else "AAPL"
    )


def _get_session_or_404(db, session_id: int, user_id: int) -> ReplaySession:
    row = db.scalar(
        select(ReplaySession).where(
            ReplaySession.id == session_id,
            ReplaySession.user_id == user_id,
        )
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Playground session not found.")
    return row


def _load_market(watchlist: list[str]) -> dict[str, list[Candle]]:
    market: dict[str, list[Candle]] = {}
    for asset in watchlist:
        market[asset] = _load_candles(asset)
    return market


def _current_price(
    session_row: ReplaySession, candles: dict[str, list[Candle]]
) -> float:
    asset = session_row.active_asset
    return float(candles[asset][session_row.current_index].close)


def _current_unrealized(session_row: ReplaySession, current_price: float) -> float:
    if session_row.position_size == 0 or session_row.position_entry_price is None:
        return 0.0
    return (current_price - float(session_row.position_entry_price)) * float(
        session_row.position_size
    )


def _current_drawdown_pct(session_row: ReplaySession, current_price: float) -> float:
    equity = float(session_row.starting_balance) + float(session_row.realized_pnl)
    equity += _current_unrealized(session_row, current_price)
    if session_row.starting_balance <= 0:
        return 0.0
    drawdown = (
        (float(session_row.starting_balance) - equity)
        / float(session_row.starting_balance)
    ) * 100
    return max(0.0, drawdown)


def _rolling_start_index(current_index: int) -> int:
    return max(0, int(current_index) - MAX_VISIBLE_CANDLES + 1)


def _sync_visible_window(session_row: ReplaySession, min_len: int) -> None:
    session_row.current_index = min(max(0, int(session_row.current_index)), min_len - 1)
    session_row.start_index = _rolling_start_index(session_row.current_index)


def _validate_protection_levels(
    side: str,
    reference_price: float,
    stop_loss: float | None,
    take_profit: float | None,
) -> None:
    if stop_loss is None and take_profit is None:
        return
    if side == "buy":
        if stop_loss is not None and stop_loss >= reference_price:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Stop-loss must be below the entry price for a long position.",
            )
        if take_profit is not None and take_profit <= reference_price:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Take-profit must be above the entry price for a long position.",
            )
    elif side == "sell":
        if stop_loss is not None and stop_loss <= reference_price:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Stop-loss must be above the entry price for a short position.",
            )
        if take_profit is not None and take_profit >= reference_price:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Take-profit must be below the entry price for a short position.",
            )


def _clear_protection_levels(session_row: ReplaySession) -> None:
    session_row.stop_loss_price = None
    session_row.take_profit_price = None


def _ensure_risk_guard(session_row: ReplaySession, current_price: float) -> None:
    drawdown = _current_drawdown_pct(session_row, current_price)
    if drawdown > float(session_row.max_drawdown_pct):
        if session_row.auto_halt_on_risk and session_row.status == "running":
            session_row.status = "paused"
            session_row.halted_reason = "Max drawdown reached. Session auto-paused."
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Risk guard triggered: maximum drawdown exceeded.",
        )
    if session_row.trade_count >= session_row.max_trades:
        if session_row.auto_halt_on_risk and session_row.status == "running":
            session_row.status = "paused"
            session_row.halted_reason = "Max trades reached. Session auto-paused."
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Risk guard triggered: maximum trades reached.",
        )


def _fill_price(
    base_price: float, side: str, slippage_bps: float
) -> tuple[float, float]:
    slippage = base_price * (slippage_bps / 10_000)
    if side == "buy":
        return base_price + slippage, slippage
    return max(0.0001, base_price - slippage), slippage


def _apply_trade_xp(session_row: ReplaySession, realized: float | None = None) -> None:
    gain = 20
    if realized is not None:
        gain += 15 if realized >= 0 else 5
    session_row.xp_points += gain
    session_row.level = max(1, session_row.xp_points // 250 + 1)


def _record_achievement(
    db, user_id: int, slug: str, title: str, description: str
) -> None:
    exists = db.scalar(
        select(ReplayAchievement).where(
            ReplayAchievement.user_id == user_id,
            ReplayAchievement.slug == slug,
        )
    )
    if exists is not None:
        return
    db.add(
        ReplayAchievement(
            user_id=user_id,
            slug=slug,
            title=title,
            description=description,
        )
    )


def _execute_market_trade(
    db,
    replay_session: ReplaySession,
    candles: dict[str, list[Candle]],
    payload: ReplayTradeRequest,
    order_type: str = "market",
    linked_order_id: int | None = None,
    forced_price: float | None = None,
    trigger_reason: str = "manual",
) -> None:
    asset = replay_session.active_asset
    base_price = (
        float(candles[asset][replay_session.current_index].close)
        if forced_price is None
        else forced_price
    )
    fill_price, slippage_paid = _fill_price(
        base_price, payload.side, float(replay_session.slippage_bps)
    )
    fee_paid = float(payload.notional) * float(replay_session.fee_bps) / 10_000

    replay_session.halted_reason = None
    _ensure_risk_guard(replay_session, base_price)

    side = payload.side.lower()
    position_size = float(replay_session.position_size)
    active_stop_loss = (
        float(replay_session.stop_loss_price)
        if replay_session.stop_loss_price is not None
        else None
    )
    active_take_profit = (
        float(replay_session.take_profit_price)
        if replay_session.take_profit_price is not None
        else None
    )

    if position_size == 0.0:
        if payload.notional > float(replay_session.max_position_notional):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Requested notional exceeds max position notional risk rule.",
            )
        _validate_protection_levels(
            side,
            fill_price,
            payload.stop_loss,
            payload.take_profit,
        )
        quantity = float(payload.notional / fill_price)
        signed_quantity = quantity if side == "buy" else -quantity
        replay_session.position_size = signed_quantity
        replay_session.position_entry_price = fill_price
        replay_session.stop_loss_price = payload.stop_loss
        replay_session.take_profit_price = payload.take_profit
        replay_session.trade_count += 1
        _apply_trade_xp(replay_session)
        db.add(
            ReplayTrade(
                session_id=replay_session.id,
                side=side.upper(),
                asset=asset,
                quantity=quantity,
                price=fill_price,
                realized_pnl=0.0,
                candle_index=int(replay_session.current_index),
                order_type=order_type,
                fee_paid=fee_paid,
                slippage_paid=slippage_paid,
                trigger_reason=trigger_reason,
                stop_loss_price=replay_session.stop_loss_price,
                take_profit_price=replay_session.take_profit_price,
                linked_order_id=linked_order_id,
            )
        )
        return

    position_is_long = position_size > 0
    closing_long = position_is_long and side == "sell"
    closing_short = (not position_is_long) and side == "buy"

    if not (closing_long or closing_short):
        direction = "long" if position_is_long else "short"
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"{direction.capitalize()} position already open. "
                "Close it before opening a position on the opposite side."
            ),
        )

    if payload.stop_loss is not None or payload.take_profit is not None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Stop-loss and take-profit can only be set when opening a new position.",
        )

    if replay_session.position_entry_price is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Position entry price is missing; cannot close.",
        )

    close_fraction = payload.close_fraction
    absolute_size = abs(position_size)
    quantity = absolute_size * close_fraction
    entry_price = float(replay_session.position_entry_price)
    if position_is_long:
        realized = (fill_price - entry_price) * quantity - fee_paid
    else:
        realized = (entry_price - fill_price) * quantity - fee_paid

    replay_session.realized_pnl += realized
    replay_session.current_balance = float(replay_session.starting_balance) + float(
        replay_session.realized_pnl
    )
    replay_session.trade_count += 1
    if realized >= 0:
        replay_session.wins += 1
    else:
        replay_session.losses += 1
    remaining = absolute_size - quantity
    if remaining <= 0.0000001:
        replay_session.position_size = 0.0
        replay_session.position_entry_price = None
        _clear_protection_levels(replay_session)
    else:
        replay_session.position_size = remaining if position_is_long else -remaining
    _apply_trade_xp(replay_session, realized)
    db.add(
        ReplayTrade(
            session_id=replay_session.id,
            side=side.upper(),
            asset=asset,
            quantity=quantity,
            price=fill_price,
            realized_pnl=realized,
            candle_index=int(replay_session.current_index),
            order_type=order_type,
            fee_paid=fee_paid,
            slippage_paid=slippage_paid,
            trigger_reason=trigger_reason,
            stop_loss_price=active_stop_loss,
            take_profit_price=active_take_profit,
            linked_order_id=linked_order_id,
        )
    )


def _create_order(
    db, replay_session: ReplaySession, payload: ReplayTradeRequest
) -> ReplayOrder:
    order = ReplayOrder(
        session_id=replay_session.id,
        side=payload.side.upper(),
        asset=replay_session.active_asset,
        order_type=payload.order_type.upper(),
        limit_price=payload.limit_price,
        stop_loss_price=payload.stop_loss,
        take_profit_price=payload.take_profit,
        notional=float(payload.notional),
        close_fraction=float(payload.close_fraction),
        status="pending",
        created_candle_index=int(replay_session.current_index),
        latency_remaining_ticks=int(replay_session.latency_ticks),
    )
    db.add(order)
    return order


def _process_pending_orders(
    db, replay_session: ReplaySession, candles: dict[str, list[Candle]]
) -> None:
    orders = list(
        db.scalars(
            select(ReplayOrder)
            .where(
                ReplayOrder.session_id == replay_session.id,
                ReplayOrder.status == "pending",
            )
            .order_by(ReplayOrder.created_at.asc(), ReplayOrder.id.asc())
        )
    )
    for order in orders:
        if order.latency_remaining_ticks > 0:
            order.latency_remaining_ticks -= 1
            continue
        asset_candle = candles[order.asset][replay_session.current_index]
        side = order.side.lower()
        if order.limit_price is None:
            continue
        trigger = (side == "buy" and asset_candle.low <= order.limit_price) or (
            side == "sell" and asset_candle.high >= order.limit_price
        )
        if not trigger:
            continue
        replay_session.active_asset = order.asset
        position_size = float(replay_session.position_size)
        is_opening = position_size == 0.0
        trade_payload = ReplayTradeRequest(
            side=side,
            notional=float(order.notional),
            order_type="market",
            close_fraction=float(order.close_fraction),
            stop_loss=(
                float(order.stop_loss_price)
                if (is_opening and order.stop_loss_price is not None)
                else None
            ),
            take_profit=(
                float(order.take_profit_price)
                if (is_opening and order.take_profit_price is not None)
                else None
            ),
        )
        _execute_market_trade(
            db,
            replay_session,
            candles,
            trade_payload,
            order_type="limit",
            linked_order_id=order.id,
            forced_price=float(order.limit_price),
            trigger_reason="limit",
        )
        order.status = "filled"
        order.filled_candle_index = int(replay_session.current_index)
        order.filled_price = float(order.limit_price)


def _process_protective_exit(
    db, replay_session: ReplaySession, candles: dict[str, list[Candle]]
) -> None:
    position_size = float(replay_session.position_size)
    if position_size == 0 or replay_session.position_entry_price is None:
        return

    active_asset = replay_session.active_asset
    candle = candles[active_asset][replay_session.current_index]
    stop_loss = (
        float(replay_session.stop_loss_price)
        if replay_session.stop_loss_price is not None
        else None
    )
    take_profit = (
        float(replay_session.take_profit_price)
        if replay_session.take_profit_price is not None
        else None
    )

    position_is_long = position_size > 0
    if position_is_long:
        hit_stop = stop_loss is not None and float(candle.low) <= stop_loss
        hit_take = take_profit is not None and float(candle.high) >= take_profit
        close_side = "sell"
    else:
        hit_stop = stop_loss is not None and float(candle.high) >= stop_loss
        hit_take = take_profit is not None and float(candle.low) <= take_profit
        close_side = "buy"

    if not hit_stop and not hit_take:
        return

    trigger_reason = "stop_loss" if hit_stop else "take_profit"
    trigger_price = stop_loss if hit_stop else take_profit
    if trigger_price is None:
        return

    payload = ReplayTradeRequest(
        side=close_side,
        notional=abs(position_size) * float(trigger_price),
        order_type="market",
        close_fraction=1.0,
    )
    _execute_market_trade(
        db,
        replay_session,
        candles,
        payload,
        order_type="market",
        forced_price=float(trigger_price),
        trigger_reason=trigger_reason,
    )


def _build_analytics(
    session_row: ReplaySession,
    trades: list[ReplayTrade],
    visible_candles: list[Candle],
    current_unrealized: float,
) -> AnalyticsSummary:
    sell_pnls = [float(t.realized_pnl) for t in trades if t.side.upper() == "SELL"]
    wins = [p for p in sell_pnls if p > 0]
    losses = [p for p in sell_pnls if p < 0]
    avg_win = sum(wins) / len(wins) if wins else 0.0
    avg_loss = sum(losses) / len(losses) if losses else 0.0
    win_rate = (len(wins) / len(sell_pnls)) if sell_pnls else 0.0
    loss_rate = 1 - win_rate if sell_pnls else 0.0
    expectancy = (win_rate * avg_win) + (loss_rate * avg_loss)
    profit_factor = (
        (sum(wins) / abs(sum(losses))) if losses else (sum(wins) if wins else 0.0)
    )

    realized_by_index: dict[int, float] = {}
    for trade in trades:
        if trade.side.upper() == "SELL":
            realized_by_index[trade.candle_index] = realized_by_index.get(
                trade.candle_index, 0.0
            ) + float(trade.realized_pnl)

    equity_curve: list[float] = []
    running_realized = 0.0
    entry_price = (
        float(session_row.position_entry_price)
        if session_row.position_entry_price
        else None
    )
    for idx, candle in enumerate(visible_candles):
        absolute_index = int(session_row.start_index) + idx
        running_realized += realized_by_index.get(absolute_index, 0.0)
        unrealized = 0.0
        if session_row.position_size != 0 and entry_price is not None:
            unrealized = (float(candle.close) - entry_price) * float(
                session_row.position_size
            )
        equity_curve.append(
            float(session_row.starting_balance) + running_realized + unrealized
        )

    if not equity_curve:
        equity_curve = [float(session_row.starting_balance)]

    peak = equity_curve[0]
    max_drawdown_pct = 0.0
    for point in equity_curve:
        peak = max(peak, point)
        if peak > 0:
            dd = ((peak - point) / peak) * 100
            max_drawdown_pct = max(max_drawdown_pct, dd)

    current_win_streak = 0
    current_loss_streak = 0
    for pnl in reversed(sell_pnls):
        if pnl > 0 and current_loss_streak == 0:
            current_win_streak += 1
        elif pnl < 0 and current_win_streak == 0:
            current_loss_streak += 1
        else:
            break

    mistakes: list[str] = []
    if current_unrealized < -0.02 * float(session_row.starting_balance):
        mistakes.append(
            "Open position is heavily underwater; consider using tighter exits."
        )
    if sell_pnls and len(losses) > len(wins):
        mistakes.append(
            "Losing trades outnumber winners. Reduce trade frequency and wait for stronger setups."
        )
    if session_row.trade_count >= session_row.max_trades:
        mistakes.append("Trade limit reached. Focus on quality over quantity.")

    return AnalyticsSummary(
        expectancy=expectancy,
        avg_win=avg_win,
        avg_loss=avg_loss,
        profit_factor=profit_factor,
        max_drawdown_pct=max_drawdown_pct,
        current_win_streak=current_win_streak,
        current_loss_streak=current_loss_streak,
        equity_curve=equity_curve,
        mistakes=mistakes,
    )


def _build_progression(
    session_row: ReplaySession, summary: ReplaySummary, analytics: AnalyticsSummary
) -> ProgressionState:
    grade = "C"
    if (
        summary.total_pnl > 0
        and summary.win_rate >= 55
        and analytics.max_drawdown_pct < 15
    ):
        grade = "A"
    elif summary.total_pnl >= 0 and summary.win_rate >= 45:
        grade = "B"
    elif summary.total_pnl < 0 and analytics.max_drawdown_pct > 25:
        grade = "D"

    badges = [
        Badge(
            slug="session_starter",
            title="Session Starter",
            description="Started and actively traded a playground session.",
        )
    ]
    if summary.total_pnl > 0:
        badges.append(
            Badge(
                slug="green_close",
                title="Green Close",
                description="Finished the session with positive total PnL.",
            )
        )
    if summary.win_rate >= 60 and summary.trade_count >= 4:
        badges.append(
            Badge(
                slug="precision_executor",
                title="Precision Executor",
                description="Kept a high win rate over multiple trades.",
            )
        )

    missions_completed = 0
    if summary.trade_count >= 3:
        missions_completed += 1
    if analytics.current_win_streak >= 2:
        missions_completed += 1
    if analytics.max_drawdown_pct < 10:
        missions_completed += 1

    return ProgressionState(
        xp_points=int(session_row.xp_points),
        level=int(session_row.level),
        session_grade=grade,
        missions_completed=missions_completed,
        badges=badges,
    )


def _build_state(
    session_row: ReplaySession, candles: dict[str, list[Candle]], db
) -> ReplaySessionState:
    active_candles = candles[session_row.active_asset]
    current_candle = active_candles[session_row.current_index]
    current_price = float(current_candle.close)
    current_unrealized = _current_unrealized(session_row, current_price)

    closed_trades = session_row.wins + session_row.losses
    win_rate = (session_row.wins / closed_trades * 100) if closed_trades else 0.0
    summary = ReplaySummary(
        total_pnl=float(session_row.realized_pnl) + current_unrealized,
        trade_count=int(session_row.trade_count),
        win_rate=win_rate,
    )

    trades = list(
        db.scalars(
            select(ReplayTrade)
            .where(ReplayTrade.session_id == session_row.id)
            .order_by(ReplayTrade.created_at.asc(), ReplayTrade.id.asc())
        )
    )
    pending_orders = list(
        db.scalars(
            select(ReplayOrder)
            .where(
                ReplayOrder.session_id == session_row.id,
                ReplayOrder.status == "pending",
            )
            .order_by(ReplayOrder.created_at.asc(), ReplayOrder.id.asc())
        )
    )
    visible_candles = active_candles[
        session_row.start_index : session_row.current_index + 1
    ]
    analytics = _build_analytics(
        session_row, list(trades), visible_candles, current_unrealized
    )
    progression = _build_progression(session_row, summary, analytics)

    market_prices = {
        symbol: float(candle_list[session_row.current_index].close)
        for symbol, candle_list in candles.items()
    }

    return ReplaySessionState(
        session_id=session_row.id,
        status=session_row.status,  # type: ignore[arg-type]
        asset=session_row.asset,
        timeframe=session_row.timeframe,
        start_index=session_row.start_index,
        current_index=session_row.current_index,
        starting_balance=float(session_row.starting_balance),
        current_balance=float(session_row.current_balance),
        realized_pnl=float(session_row.realized_pnl),
        watchlist=_decode_watchlist(session_row.watchlist),
        active_asset=session_row.active_asset,
        market_prices=market_prices,
        replay_speed_ms=int(session_row.replay_speed_ms),
        halted_reason=session_row.halted_reason,
        risk_settings=RiskSettings(
            max_position_notional=float(session_row.max_position_notional),
            max_drawdown_pct=float(session_row.max_drawdown_pct),
            max_trades=int(session_row.max_trades),
            auto_halt_on_risk=bool(session_row.auto_halt_on_risk),
        ),
        realism_settings=RealismSettings(
            fee_bps=float(session_row.fee_bps),
            slippage_bps=float(session_row.slippage_bps),
            latency_ticks=int(session_row.latency_ticks),
        ),
        position=PositionState(
            size=float(session_row.position_size),
            entry_price=(
                float(session_row.position_entry_price)
                if session_row.position_entry_price is not None
                else None
            ),
            current_price=current_price,
            unrealized_pnl=current_unrealized,
            stop_loss_price=(
                float(session_row.stop_loss_price)
                if session_row.stop_loss_price is not None
                else None
            ),
            take_profit_price=(
                float(session_row.take_profit_price)
                if session_row.take_profit_price is not None
                else None
            ),
        ),
        summary=summary,
        analytics=analytics,
        progression=progression,
        visible_candles=visible_candles,
        trades=[
            {
                "id": trade.id,
                "side": trade.side.lower(),
                "asset": trade.asset,
                "quantity": float(trade.quantity),
                "price": float(trade.price),
                "realized_pnl": float(trade.realized_pnl),
                "candle_index": int(trade.candle_index),
                "order_type": trade.order_type.lower(),
                "fee_paid": float(trade.fee_paid),
                "slippage_paid": float(trade.slippage_paid),
                "trigger_reason": trade.trigger_reason,
                "stop_loss_price": (
                    float(trade.stop_loss_price)
                    if trade.stop_loss_price is not None
                    else None
                ),
                "take_profit_price": (
                    float(trade.take_profit_price)
                    if trade.take_profit_price is not None
                    else None
                ),
                "created_at": trade.created_at,
            }
            for trade in trades
        ],
        pending_orders=[
            {
                "id": order.id,
                "side": order.side.lower(),
                "asset": order.asset,
                "order_type": order.order_type.lower(),
                "limit_price": (
                    float(order.limit_price) if order.limit_price is not None else None
                ),
                "stop_loss_price": (
                    float(order.stop_loss_price)
                    if order.stop_loss_price is not None
                    else None
                ),
                "take_profit_price": (
                    float(order.take_profit_price)
                    if order.take_profit_price is not None
                    else None
                ),
                "notional": float(order.notional),
                "close_fraction": float(order.close_fraction),
                "status": order.status.lower(),
                "created_candle_index": int(order.created_candle_index),
                "filled_candle_index": order.filled_candle_index,
                "filled_price": (
                    float(order.filled_price)
                    if order.filled_price is not None
                    else None
                ),
                "latency_remaining_ticks": int(order.latency_remaining_ticks),
                "created_at": order.created_at,
                "updated_at": order.updated_at,
            }
            for order in pending_orders
        ],
    )


def _load_state(session_id: int, user_id: int) -> ReplaySessionState:
    with session_scope() as db:
        session_row = _get_session_or_404(db, session_id, user_id)
        watchlist = _decode_watchlist(session_row.watchlist)
        candles = _load_market(watchlist)
        min_len = min(len(series) for series in candles.values())
        _sync_visible_window(session_row, min_len)
        return _build_state(session_row, candles, db)


def start_session(
    current_user: User, payload: StartSessionRequest
) -> ReplaySessionState:
    _require_database()
    watchlist = _normalize_watchlist(payload.asset, payload.watchlist)
    candles = _load_market(watchlist)
    min_len = min(len(series) for series in candles.values())
    initial_current_index = (
        0
        if min_len <= 2
        else min(
            min_len - 2,
            min(
                INITIAL_VISIBLE_CANDLES - 1,
                max(1, min_len - FUTURE_BUFFER_CANDLES - 1),
            ),
        )
    )

    with session_scope() as db:
        replay_session = ReplaySession(
            user_id=current_user.id,
            asset=payload.asset.strip().upper(),
            active_asset=payload.asset.strip().upper(),
            watchlist=",".join(watchlist),
            timeframe=payload.timeframe.strip(),
            start_index=_rolling_start_index(initial_current_index),
            current_index=initial_current_index,
            status="running",
            starting_balance=float(payload.starting_balance),
            current_balance=float(payload.starting_balance),
            replay_speed_ms=payload.replay_speed_ms,
            fee_bps=float(payload.realism_settings.fee_bps),
            slippage_bps=float(payload.realism_settings.slippage_bps),
            latency_ticks=int(payload.realism_settings.latency_ticks),
            max_position_notional=float(payload.risk_settings.max_position_notional),
            max_drawdown_pct=float(payload.risk_settings.max_drawdown_pct),
            max_trades=int(payload.risk_settings.max_trades),
            auto_halt_on_risk=bool(payload.risk_settings.auto_halt_on_risk),
        )
        db.add(replay_session)
        db.flush()
        session_id = replay_session.id
    emit_application_metric(
        "PlaygroundSessionStarted",
        service="playground",
        operation="start_session",
        properties={"user_id": current_user.id, "asset": payload.asset.upper()},
    )
    log_event(
        "playground_session_started",
        user_id=current_user.id,
        session_id=session_id,
        asset=payload.asset.upper(),
    )
    return _load_state(session_id, current_user.id)


def get_session_state(session_id: int, current_user: User) -> ReplaySessionState:
    _require_database()
    return _load_state(session_id, current_user.id)


def advance_session(session_id: int, current_user: User) -> ReplaySessionState:
    _require_database()
    with session_scope() as db:
        session_row = _get_session_or_404(db, session_id, current_user.id)
        _assert_session_state(session_row, {"running"})
        watchlist = _decode_watchlist(session_row.watchlist)
        candles = _load_market(watchlist)
        min_len = min(len(series) for series in candles.values())
        if session_row.current_index >= min_len - 1:
            session_row.status = "ended"
            session_row.ended_at = datetime.now(UTC)
        else:
            session_row.current_index += 1
            _sync_visible_window(session_row, min_len)
            _process_protective_exit(db, session_row, candles)
            _process_pending_orders(db, session_row, candles)
    emit_application_metric(
        "PlaygroundSessionAdvanced",
        service="playground",
        operation="advance_session",
        properties={"session_id": session_id},
    )
    return _load_state(session_id, current_user.id)


def pause_session(session_id: int, current_user: User) -> ReplaySessionState:
    _require_database()
    with session_scope() as db:
        replay_session = _get_session_or_404(db, session_id, current_user.id)
        _assert_session_state(replay_session, {"running"})
        replay_session.status = "paused"
    return _load_state(session_id, current_user.id)


def resume_session(session_id: int, current_user: User) -> ReplaySessionState:
    _require_database()
    with session_scope() as db:
        replay_session = _get_session_or_404(db, session_id, current_user.id)
        _assert_session_state(replay_session, {"paused"})
        replay_session.status = "running"
        replay_session.halted_reason = None
    return _load_state(session_id, current_user.id)


def end_session(session_id: int, current_user: User) -> ReplaySessionState:
    _require_database()
    with session_scope() as db:
        replay_session = _get_session_or_404(db, session_id, current_user.id)
        watchlist = _decode_watchlist(replay_session.watchlist)
        candles = _load_market(watchlist)
        if replay_session.status != "ended":
            replay_session.status = "ended"
            replay_session.ended_at = datetime.now(UTC)
            if (
                replay_session.position_size != 0
                and replay_session.position_entry_price
            ):
                close_side = "sell" if replay_session.position_size > 0 else "buy"
                current_close = float(
                    candles[replay_session.active_asset][
                        replay_session.current_index
                    ].close
                )
                payload = ReplayTradeRequest(
                    side=close_side,
                    notional=abs(float(replay_session.position_size)) * current_close,
                    order_type="market",
                    close_fraction=1.0,
                )
                _execute_market_trade(
                    db,
                    replay_session,
                    candles,
                    payload,
                    order_type="market",
                )
            pending_orders = list(
                db.scalars(
                    select(ReplayOrder).where(
                        ReplayOrder.session_id == replay_session.id,
                        ReplayOrder.status == "pending",
                    )
                )
            )
            for order in pending_orders:
                order.status = "expired"
            if replay_session.trade_count >= 1:
                _record_achievement(
                    db,
                    current_user.id,
                    "first_session",
                    "First Session Complete",
                    "Completed a full Playground session.",
                )
    return _load_state(session_id, current_user.id)


def place_trade(
    session_id: int, current_user: User, payload: ReplayTradeRequest
) -> ReplaySessionState:
    _require_database()
    with session_scope() as db:
        replay_session = _get_session_or_404(db, session_id, current_user.id)
        _assert_session_state(replay_session, {"running", "paused"})
        watchlist = _decode_watchlist(replay_session.watchlist)
        candles = _load_market(watchlist)
        if payload.order_type == "limit":
            if payload.limit_price is None:
                raise HTTPException(
                    status_code=422, detail="limit_price is required for limit orders."
                )
            reference_price = float(payload.limit_price)
            _validate_protection_levels(
                payload.side.lower(),
                reference_price,
                payload.stop_loss,
                payload.take_profit,
            )
            _create_order(db, replay_session, payload)
        else:
            _execute_market_trade(
                db, replay_session, candles, payload, order_type="market"
            )
        if replay_session.trade_count >= 1:
            _record_achievement(
                db,
                current_user.id,
                "first_trade",
                "First Trade",
                "Placed your first Playground trade.",
            )
    emit_application_metric(
        "PlaygroundTradePlaced",
        service="playground",
        operation="place_trade",
        properties={
            "session_id": session_id,
            "side": payload.side,
            "type": payload.order_type,
        },
    )
    return _load_state(session_id, current_user.id)


def cancel_order(
    session_id: int,
    order_id: int,
    current_user: User,
    payload: ReplayOrderCancelRequest | None = None,
) -> ReplaySessionState:
    _require_database()
    with session_scope() as db:
        replay_session = _get_session_or_404(db, session_id, current_user.id)
        order = db.scalar(
            select(ReplayOrder).where(
                ReplayOrder.id == order_id,
                ReplayOrder.session_id == replay_session.id,
            )
        )
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found.")
        if order.status != "pending":
            raise HTTPException(
                status_code=409, detail="Only pending orders can be cancelled."
            )
        order.status = "cancelled"
    return _load_state(session_id, current_user.id)


def update_risk_settings(
    session_id: int, current_user: User, payload: RiskSettings
) -> ReplaySessionState:
    _require_database()
    with session_scope() as db:
        replay_session = _get_session_or_404(db, session_id, current_user.id)
        replay_session.max_position_notional = float(payload.max_position_notional)
        replay_session.max_drawdown_pct = float(payload.max_drawdown_pct)
        replay_session.max_trades = int(payload.max_trades)
        replay_session.auto_halt_on_risk = bool(payload.auto_halt_on_risk)
    return _load_state(session_id, current_user.id)


def update_realism_settings(
    session_id: int, current_user: User, payload: RealismSettings
) -> ReplaySessionState:
    _require_database()
    with session_scope() as db:
        replay_session = _get_session_or_404(db, session_id, current_user.id)
        replay_session.fee_bps = float(payload.fee_bps)
        replay_session.slippage_bps = float(payload.slippage_bps)
        replay_session.latency_ticks = int(payload.latency_ticks)
    return _load_state(session_id, current_user.id)


def update_controls(
    session_id: int, current_user: User, payload: ReplayControlsRequest
) -> ReplaySessionState:
    _require_database()
    with session_scope() as db:
        replay_session = _get_session_or_404(db, session_id, current_user.id)
        watchlist = _decode_watchlist(replay_session.watchlist)
        candles = _load_market(watchlist)
        min_len = min(len(series) for series in candles.values())
        if payload.replay_speed_ms is not None:
            replay_session.replay_speed_ms = int(payload.replay_speed_ms)
        if payload.active_asset is not None:
            active = payload.active_asset.strip().upper()
            if active not in watchlist:
                raise HTTPException(
                    status_code=422, detail="Active asset must be in watchlist."
                )
            if (
                replay_session.position_size != 0
                and replay_session.active_asset != active
            ):
                raise HTTPException(
                    status_code=409,
                    detail="Close the open position before switching assets.",
                )
            replay_session.active_asset = active
        if payload.seek_index is not None:
            if payload.seek_index < replay_session.current_index:
                raise HTTPException(
                    status_code=409,
                    detail="Cannot seek backwards in an active replay.",
                )
            replay_session.current_index = min(int(payload.seek_index), min_len - 1)
        elif payload.seek_date is not None:
            active = replay_session.active_asset
            target_idx = None
            for idx, candle in enumerate(candles[active]):
                if candle.date >= payload.seek_date:
                    target_idx = idx
                    break
            if target_idx is None:
                raise HTTPException(
                    status_code=404,
                    detail="Seek date is outside available candle range.",
                )
            if target_idx < replay_session.current_index:
                raise HTTPException(
                    status_code=409, detail="Cannot seek backwards in replay."
                )
            replay_session.current_index = target_idx
        if replay_session.current_index >= min_len - 1:
            replay_session.current_index = min_len - 1
            replay_session.status = "ended"
            replay_session.ended_at = datetime.now(UTC)
        _sync_visible_window(replay_session, min_len)
    return _load_state(session_id, current_user.id)


def get_analytics(session_id: int, current_user: User) -> AnalyticsSummary:
    state = get_session_state(session_id, current_user)
    return state.analytics


def get_progression(session_id: int, current_user: User) -> ReplayProgressionResponse:
    state = get_session_state(session_id, current_user)
    with session_scope() as db:
        achievements = list(
            db.scalars(
                select(ReplayAchievement)
                .where(ReplayAchievement.user_id == current_user.id)
                .order_by(ReplayAchievement.earned_at.desc())
            )
        )
    return ReplayProgressionResponse(
        session_id=session_id,
        progression=state.progression,
        achievements=[
            ReplayAchievementView(
                slug=item.slug,
                title=item.title,
                description=item.description,
                earned_at=item.earned_at,
            )
            for item in achievements
        ],
    )
