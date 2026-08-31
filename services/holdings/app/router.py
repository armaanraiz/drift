from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from backend.auth import get_current_user
from backend.db.models import User

from .schemas import (
    AddHoldingRequest,
    AddStockRequest,
    CreatePortfolioRequest,
    HoldingResponse,
    PortfolioResponse,
    UpdateHoldingRequest,
)
from .service import (
    add_new_holding,
    add_stock,
    create_new_portfolio,
    get_single_portfolio,
    list_portfolios,
    remove_holding,
    remove_portfolio,
    update_existing_holding,
)

try:
    from .snaptrade import get_snaptrade_connection_url, sync_snaptrade_holdings

    _snaptrade_available = True
except ImportError:
    _snaptrade_available = False

router = APIRouter()


@router.get(
    "/portfolios",
    response_model=list[PortfolioResponse],
    summary="List all portfolios for the current user",
    responses={
        200: {"description": "Portfolios returned successfully."},
        401: {"description": "A valid bearer token is required."},
    },
)
def get_portfolios(user: User = Depends(get_current_user)):
    return list_portfolios(user.id)


@router.post(
    "/portfolios",
    response_model=PortfolioResponse,
    status_code=201,
    summary="Create a new portfolio",
    responses={
        201: {"description": "Portfolio created successfully."},
        401: {"description": "A valid bearer token is required."},
        422: {"description": "The request body failed validation."},
    },
)
def create_portfolio(
    req: CreatePortfolioRequest, user: User = Depends(get_current_user)
):
    return create_new_portfolio(user.id, req)


@router.get(
    "/portfolios/{portfolio_id}",
    response_model=PortfolioResponse,
    summary="Get a portfolio by ID",
    responses={
        200: {"description": "Portfolio returned successfully."},
        401: {"description": "A valid bearer token is required."},
        404: {"description": "Portfolio not found."},
    },
)
def get_portfolio(portfolio_id: int, user: User = Depends(get_current_user)):
    return get_single_portfolio(user.id, portfolio_id)


@router.delete(
    "/portfolios/{portfolio_id}",
    status_code=204,
    summary="Delete a portfolio",
    responses={
        204: {"description": "Portfolio deleted."},
        401: {"description": "A valid bearer token is required."},
        404: {"description": "Portfolio not found."},
    },
)
def delete_portfolio_endpoint(
    portfolio_id: int, user: User = Depends(get_current_user)
):
    remove_portfolio(user.id, portfolio_id)


@router.post(
    "/stocks",
    response_model=HoldingResponse,
    status_code=201,
    summary="Add a stock (auto-detects US/AUS market)",
    description=(
        "Add a stock to your holdings. The market is auto-detected from the "
        "ticker symbol (.AX suffix = AUS, otherwise US). The stock is "
        "automatically placed in the correct portfolio."
    ),
    responses={
        201: {"description": "Stock added successfully."},
        401: {"description": "A valid bearer token is required."},
        422: {"description": "Invalid symbol or request body."},
    },
)
def add_stock_endpoint(
    req: AddStockRequest,
    user: User = Depends(get_current_user),
):
    return add_stock(user.id, req)


@router.post(
    "/portfolios/{portfolio_id}/holdings",
    response_model=HoldingResponse,
    status_code=201,
    summary="Add a holding to a portfolio",
    responses={
        201: {"description": "Holding added successfully."},
        401: {"description": "A valid bearer token is required."},
        404: {"description": "Portfolio not found."},
        422: {"description": "The request body failed validation."},
    },
)
def add_holding(
    portfolio_id: int,
    req: AddHoldingRequest,
    user: User = Depends(get_current_user),
):
    return add_new_holding(user.id, portfolio_id, req)


@router.patch(
    "/holdings/{holding_id}",
    response_model=HoldingResponse,
    summary="Update a holding",
    responses={
        200: {"description": "Holding updated successfully."},
        401: {"description": "A valid bearer token is required."},
        404: {"description": "Holding not found."},
        422: {"description": "The request body failed validation."},
    },
)
def update_holding_endpoint(
    holding_id: int,
    req: UpdateHoldingRequest,
    user: User = Depends(get_current_user),
):
    return update_existing_holding(user.id, holding_id, req)


@router.delete(
    "/holdings/{holding_id}",
    status_code=204,
    summary="Delete a holding",
    responses={
        204: {"description": "Holding deleted."},
        401: {"description": "A valid bearer token is required."},
        404: {"description": "Holding not found."},
    },
)
def delete_holding_endpoint(holding_id: int, user: User = Depends(get_current_user)):
    remove_holding(user.id, holding_id)


# --- SnapTrade ---


class SnapTradeConnectRequest(BaseModel):
    broker: str = ""


class SnapTradeConnectResponse(BaseModel):
    redirect_url: str


class SnapTradeSyncResponse(BaseModel):
    imported: int
    holdings: list[dict]


@router.post(
    "/snaptrade/connect",
    response_model=SnapTradeConnectResponse,
    summary="Get a SnapTrade redirect URL to connect a brokerage",
    responses={
        200: {"description": "Redirect URL returned."},
        401: {"description": "A valid bearer token is required."},
    },
)
def snaptrade_connect(
    req: SnapTradeConnectRequest = SnapTradeConnectRequest(),
    user: User = Depends(get_current_user),
):
    if not _snaptrade_available:
        raise HTTPException(status_code=501, detail="SnapTrade SDK not installed.")
    try:
        url = get_snaptrade_connection_url(user.id, req.broker)
        return SnapTradeConnectResponse(redirect_url=url)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"SnapTrade error: {e}")


@router.post(
    "/snaptrade/sync",
    response_model=SnapTradeSyncResponse,
    summary="Sync holdings from connected brokerage into Drift portfolios",
    responses={
        200: {"description": "Holdings synced successfully."},
        401: {"description": "A valid bearer token is required."},
        400: {"description": "No broker connected."},
    },
)
def snaptrade_sync(user: User = Depends(get_current_user)):
    if not _snaptrade_available:
        raise HTTPException(status_code=501, detail="SnapTrade SDK not installed.")
    try:
        imported = sync_snaptrade_holdings(user.id)
        return SnapTradeSyncResponse(imported=len(imported), holdings=imported)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"SnapTrade sync error: {e}")
