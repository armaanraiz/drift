import yfinance as yf
from fastapi import HTTPException

from backend.db.repository import (
    add_holding,
    create_portfolio,
    delete_holding,
    delete_portfolio,
    get_or_create_market_portfolio,
    get_portfolio,
    get_portfolios,
    update_holding,
)
from backend.observability import emit_application_metric, log_event

from .schemas import (
    AddHoldingRequest,
    AddStockRequest,
    CreatePortfolioRequest,
    HoldingResponse,
    PortfolioResponse,
    UpdateHoldingRequest,
)


def _detect_market(symbol: str) -> str:
    """Detect market from ticker suffix. .AX = AUS, otherwise US."""
    return "AUS" if symbol.upper().endswith(".AX") else "US"


def _validate_symbol(symbol: str) -> None:
    """Check that a ticker symbol exists by fetching a short price history."""
    try:
        ticker = yf.Ticker(symbol)
        hist = ticker.history(period="5d")
        if hist.empty:
            raise ValueError
    except Exception:
        raise HTTPException(
            status_code=422,
            detail=f"Symbol '{symbol}' is not a valid ticker.",
        )


def _portfolio_to_response(p) -> PortfolioResponse:
    return PortfolioResponse(
        id=p.id,
        name=p.name,
        holdings=[
            HoldingResponse(
                id=h.id,
                symbol=h.symbol,
                quantity=h.quantity,
                purchase_price=h.purchase_price,
                purchase_date=h.purchase_date,
            )
            for h in p.holdings
        ],
    )


def list_portfolios(user_id: int) -> list[PortfolioResponse]:
    emit_application_metric(
        "PortfolioListRequests",
        service="holdings",
        operation="list_portfolios",
    )
    portfolios = get_portfolios(user_id)
    return [_portfolio_to_response(p) for p in portfolios]


def create_new_portfolio(
    user_id: int, req: CreatePortfolioRequest
) -> PortfolioResponse:
    emit_application_metric(
        "PortfolioCreateRequests",
        service="holdings",
        operation="create_portfolio",
    )
    portfolio = create_portfolio(user_id, req.name)
    log_event("portfolio_created", user_id=user_id, portfolio_id=portfolio.id)
    return _portfolio_to_response(portfolio)


def get_single_portfolio(user_id: int, portfolio_id: int) -> PortfolioResponse:
    portfolio = get_portfolio(user_id, portfolio_id)
    if portfolio is None:
        raise HTTPException(status_code=404, detail="Portfolio not found.")
    return _portfolio_to_response(portfolio)


def remove_portfolio(user_id: int, portfolio_id: int) -> None:
    deleted = delete_portfolio(user_id, portfolio_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Portfolio not found.")
    log_event("portfolio_deleted", user_id=user_id, portfolio_id=portfolio_id)


def add_new_holding(
    user_id: int, portfolio_id: int, req: AddHoldingRequest
) -> HoldingResponse:
    emit_application_metric(
        "HoldingAddRequests",
        service="holdings",
        operation="add_holding",
        properties={"symbol": req.symbol},
    )
    _validate_symbol(req.symbol)
    holding = add_holding(
        user_id=user_id,
        portfolio_id=portfolio_id,
        symbol=req.symbol,
        quantity=req.quantity,
        purchase_price=req.purchase_price,
        purchase_date=req.purchase_date,
    )
    if holding is None:
        raise HTTPException(status_code=404, detail="Portfolio not found.")
    log_event(
        "holding_added",
        user_id=user_id,
        portfolio_id=portfolio_id,
        symbol=req.symbol,
    )
    return HoldingResponse(
        id=holding.id,
        symbol=holding.symbol,
        quantity=holding.quantity,
        purchase_price=holding.purchase_price,
        purchase_date=holding.purchase_date,
    )


def update_existing_holding(
    user_id: int, holding_id: int, req: UpdateHoldingRequest
) -> HoldingResponse:
    holding = update_holding(
        user_id=user_id,
        holding_id=holding_id,
        quantity=req.quantity,
        purchase_price=req.purchase_price,
        purchase_date=req.purchase_date,
    )
    if holding is None:
        raise HTTPException(status_code=404, detail="Holding not found.")
    log_event("holding_updated", user_id=user_id, holding_id=holding_id)
    return HoldingResponse(
        id=holding.id,
        symbol=holding.symbol,
        quantity=holding.quantity,
        purchase_price=holding.purchase_price,
        purchase_date=holding.purchase_date,
    )


def remove_holding(user_id: int, holding_id: int) -> None:
    deleted = delete_holding(user_id, holding_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Holding not found.")
    log_event("holding_deleted", user_id=user_id, holding_id=holding_id)


def add_stock(user_id: int, req: AddStockRequest) -> HoldingResponse:
    """Add a stock — auto-detects market and routes to US/AUS portfolio."""
    market = _detect_market(req.symbol)
    _validate_symbol(req.symbol)

    portfolio = get_or_create_market_portfolio(user_id, market)

    emit_application_metric(
        "StockAddRequests",
        service="holdings",
        operation="add_stock",
        properties={"symbol": req.symbol, "market": market},
    )

    holding = add_holding(
        user_id=user_id,
        portfolio_id=portfolio.id,
        symbol=req.symbol,
        quantity=req.quantity,
        purchase_price=req.purchase_price,
        purchase_date=req.purchase_date,
    )
    if holding is None:
        raise HTTPException(status_code=500, detail="Failed to add stock.")

    log_event(
        "stock_added",
        user_id=user_id,
        symbol=req.symbol,
        market=market,
        portfolio_id=portfolio.id,
    )
    return HoldingResponse(
        id=holding.id,
        symbol=holding.symbol,
        quantity=holding.quantity,
        purchase_price=holding.purchase_price,
        purchase_date=holding.purchase_date,
    )
