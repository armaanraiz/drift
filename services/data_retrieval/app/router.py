from typing import List

from fastapi import APIRouter, Depends, Query

from backend.auth import get_current_user
from .schemas import RetrievalRequest, RetrievalResponse, SearchResult, QuoteResponse
from .service import fetch_price_history, search_symbols, get_quote

router = APIRouter(dependencies=[Depends(get_current_user)])


@router.post(
    "/retrieve",
    response_model=RetrievalResponse,
    summary="Retrieve price history for a symbol",
    description=(
        "Returns historical price data for a ticker symbol. The API uses cached "
        "database data when available and refreshes from the upstream source when needed."
    ),
    response_description="Historical price series for the requested symbol.",
    responses={
        200: {"description": "Price history returned successfully."},
        401: {"description": "A valid bearer token is required."},
        404: {
            "description": "No price history could be found for the requested symbol."
        },
        422: {"description": "The request body failed validation."},
        502: {"description": "The upstream market data provider returned an error."},
    },
)
def retrieve_data(req: RetrievalRequest):
    return fetch_price_history(req)


@router.get(
    "/search",
    response_model=List[SearchResult],
    summary="Search for ticker symbols",
    description="Returns matching stock/ETF symbols for autocomplete.",
    responses={
        200: {"description": "Search results returned."},
        401: {"description": "A valid bearer token is required."},
    },
)
def search_tickers(
    q: str = Query(..., min_length=1, description="Search query"),
    limit: int = Query(8, ge=1, le=20),
):
    return search_symbols(q, limit)


@router.get(
    "/quote/{symbol}",
    response_model=QuoteResponse,
    summary="Get current price for a symbol",
    responses={
        200: {"description": "Quote returned."},
        401: {"description": "A valid bearer token is required."},
        404: {"description": "Symbol not found or no price data."},
    },
)
def quote_symbol(symbol: str):
    return get_quote(symbol)
