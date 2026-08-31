from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Protocol, Sequence

from sqlalchemy import Select, select

from .models import Holding, Portfolio, PriceHistory, Symbol, User
from .session import database_enabled, session_scope


class PriceRecordInput(Protocol):
    date: str
    open: float
    high: float
    low: float
    close: float
    volume: int


@dataclass(frozen=True)
class StoredPriceRecord:
    date: str
    open: float
    high: float
    low: float
    close: float
    volume: int


def _parse_iso_date(value: str) -> date:
    return datetime.strptime(value, "%Y-%m-%d").date()


def _ensure_symbol(session, ticker: str) -> Symbol:
    normalized = ticker.strip().upper()
    symbol = session.scalar(select(Symbol).where(Symbol.ticker == normalized))
    if symbol is None:
        symbol = Symbol(ticker=normalized)
        session.add(symbol)
        session.flush()
    return symbol


def upsert_price_history(
    symbol: str,
    records: Sequence[PriceRecordInput],
    source: str = "yfinance",
) -> int:
    if not database_enabled() or not records:
        return 0

    with session_scope() as session:
        symbol_row = _ensure_symbol(session, symbol)
        existing_rows = {
            row.trade_date: row
            for row in session.scalars(
                select(PriceHistory).where(
                    PriceHistory.symbol_id == symbol_row.id,
                    PriceHistory.source == source,
                    PriceHistory.trade_date.in_(
                        [_parse_iso_date(record.date) for record in records]
                    ),
                )
            )
        }

        for record in records:
            trade_date = _parse_iso_date(record.date)
            if trade_date in existing_rows:
                row = existing_rows[trade_date]
                row.open_price = float(record.open)
                row.high_price = float(record.high)
                row.low_price = float(record.low)
                row.close_price = float(record.close)
                row.volume = int(record.volume)
            else:
                session.add(
                    PriceHistory(
                        symbol_id=symbol_row.id,
                        trade_date=trade_date,
                        source=source,
                        open_price=float(record.open),
                        high_price=float(record.high),
                        low_price=float(record.low),
                        close_price=float(record.close),
                        volume=int(record.volume),
                    )
                )

        return len(records)


def get_price_history(
    symbol: str,
    start_date: str | None = None,
    end_date: str | None = None,
    source: str = "yfinance",
) -> list[StoredPriceRecord]:
    if not database_enabled():
        return []

    with session_scope() as session:
        statement: Select[tuple[PriceHistory]] = (
            select(PriceHistory)
            .join(Symbol, PriceHistory.symbol_id == Symbol.id)
            .where(
                Symbol.ticker == symbol.strip().upper(), PriceHistory.source == source
            )
            .order_by(PriceHistory.trade_date.asc())
        )

        if start_date:
            statement = statement.where(
                PriceHistory.trade_date >= _parse_iso_date(start_date)
            )
        if end_date:
            statement = statement.where(
                PriceHistory.trade_date <= _parse_iso_date(end_date)
            )

        rows = session.scalars(statement).all()
        return [
            StoredPriceRecord(
                date=row.trade_date.isoformat(),
                open=float(row.open_price),
                high=float(row.high_price),
                low=float(row.low_price),
                close=float(row.close_price),
                volume=int(row.volume),
            )
            for row in rows
        ]


def has_price_history_gap(
    symbol: str,
    start_date: str | None = None,
    end_date: str | None = None,
    source: str = "yfinance",
) -> bool:
    rows = get_price_history(
        symbol, start_date=start_date, end_date=end_date, source=source
    )
    if not rows:
        return True

    if start_date and rows[0].date > start_date:
        return True
    if end_date and rows[-1].date < end_date:
        return True

    if end_date is None:
        latest_cached = _parse_iso_date(rows[-1].date)
        # Refresh open-ended requests when the cache is older than one day.
        if latest_cached < date.today() - timedelta(days=1):
            return True

    return False


# --- Portfolio & Holdings ---


@dataclass(frozen=True)
class StoredHolding:
    id: int
    symbol: str
    quantity: float
    purchase_price: float
    purchase_date: str | None


@dataclass(frozen=True)
class StoredPortfolio:
    id: int
    name: str
    holdings: list[StoredHolding]


def _holding_to_stored(h: Holding) -> StoredHolding:
    return StoredHolding(
        id=h.id,
        symbol=h.symbol,
        quantity=float(h.quantity),
        purchase_price=float(h.purchase_price),
        purchase_date=h.purchase_date.isoformat() if h.purchase_date else None,
    )


def create_portfolio(user_id: int, name: str = "My Portfolio") -> StoredPortfolio:
    with session_scope() as session:
        portfolio = Portfolio(user_id=user_id, name=name)
        session.add(portfolio)
        session.flush()
        return StoredPortfolio(id=portfolio.id, name=portfolio.name, holdings=[])


def get_or_create_market_portfolio(user_id: int, market: str) -> StoredPortfolio:
    """Get or create the US/AUS portfolio for a user."""
    name = "US Holdings" if market == "US" else "AUS Holdings"
    with session_scope() as session:
        portfolio = session.scalar(
            select(Portfolio).where(
                Portfolio.user_id == user_id, Portfolio.name == name
            )
        )
        if portfolio is None:
            portfolio = Portfolio(user_id=user_id, name=name)
            session.add(portfolio)
            session.flush()
        return StoredPortfolio(
            id=portfolio.id,
            name=portfolio.name,
            holdings=[_holding_to_stored(h) for h in portfolio.holdings],
        )


def get_portfolios(user_id: int) -> list[StoredPortfolio]:
    with session_scope() as session:
        portfolios = session.scalars(
            select(Portfolio).where(Portfolio.user_id == user_id)
        ).all()
        return [
            StoredPortfolio(
                id=p.id,
                name=p.name,
                holdings=[_holding_to_stored(h) for h in p.holdings],
            )
            for p in portfolios
        ]


def get_portfolio(user_id: int, portfolio_id: int) -> StoredPortfolio | None:
    with session_scope() as session:
        portfolio = session.scalar(
            select(Portfolio).where(
                Portfolio.id == portfolio_id, Portfolio.user_id == user_id
            )
        )
        if portfolio is None:
            return None
        return StoredPortfolio(
            id=portfolio.id,
            name=portfolio.name,
            holdings=[_holding_to_stored(h) for h in portfolio.holdings],
        )


def delete_portfolio(user_id: int, portfolio_id: int) -> bool:
    with session_scope() as session:
        portfolio = session.scalar(
            select(Portfolio).where(
                Portfolio.id == portfolio_id, Portfolio.user_id == user_id
            )
        )
        if portfolio is None:
            return False
        session.delete(portfolio)
        return True


def add_holding(
    user_id: int,
    portfolio_id: int,
    symbol: str,
    quantity: float,
    purchase_price: float,
    purchase_date: str | None = None,
) -> StoredHolding | None:
    with session_scope() as session:
        portfolio = session.scalar(
            select(Portfolio).where(
                Portfolio.id == portfolio_id, Portfolio.user_id == user_id
            )
        )
        if portfolio is None:
            return None

        clean_symbol = symbol.strip().upper()
        existing = session.scalar(
            select(Holding).where(
                Holding.portfolio_id == portfolio.id,
                Holding.symbol == clean_symbol,
            )
        )

        if existing is not None:
            # Weighted average purchase price
            total_cost = (existing.quantity * existing.purchase_price) + (
                quantity * purchase_price
            )
            new_qty = existing.quantity + quantity
            existing.quantity = new_qty
            existing.purchase_price = round(total_cost / new_qty, 4) if new_qty else 0
            if purchase_date:
                existing.purchase_date = _parse_iso_date(purchase_date)
            session.flush()
            return _holding_to_stored(existing)

        parsed_date = _parse_iso_date(purchase_date) if purchase_date else None
        holding = Holding(
            portfolio_id=portfolio.id,
            symbol=clean_symbol,
            quantity=quantity,
            purchase_price=purchase_price,
            purchase_date=parsed_date,
        )
        session.add(holding)
        session.flush()
        return _holding_to_stored(holding)


def update_holding(
    user_id: int,
    holding_id: int,
    quantity: float | None = None,
    purchase_price: float | None = None,
    purchase_date: str | None = None,
) -> StoredHolding | None:
    with session_scope() as session:
        holding = session.scalar(
            select(Holding)
            .join(Portfolio, Holding.portfolio_id == Portfolio.id)
            .where(Holding.id == holding_id, Portfolio.user_id == user_id)
        )
        if holding is None:
            return None

        if quantity is not None:
            holding.quantity = quantity
        if purchase_price is not None:
            holding.purchase_price = purchase_price
        if purchase_date is not None:
            holding.purchase_date = _parse_iso_date(purchase_date)

        session.flush()
        return _holding_to_stored(holding)


def delete_holding(user_id: int, holding_id: int) -> bool:
    with session_scope() as session:
        holding = session.scalar(
            select(Holding)
            .join(Portfolio, Holding.portfolio_id == Portfolio.id)
            .where(Holding.id == holding_id, Portfolio.user_id == user_id)
        )
        if holding is None:
            return False
        session.delete(holding)
        return True


def save_snaptrade_creds(user_id: int, user_secret: str) -> None:
    with session_scope() as session:
        user = session.get(User, user_id)
        if user:
            user.snaptrade_user_secret = user_secret
            session.commit()


def get_snaptrade_creds(user_id: int) -> dict | None:
    with session_scope() as session:
        user = session.get(User, user_id)

        if user is None or user.snaptrade_user_secret is None:
            return None

        return user.snaptrade_user_secret
