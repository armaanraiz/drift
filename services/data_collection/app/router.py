from fastapi import APIRouter, Depends

from backend.auth import get_current_user
from .schemas import DataSourceRequest, CollectionResponse
from .service import collect_data

router = APIRouter(dependencies=[Depends(get_current_user)])


@router.post(
    "/fetch",
    response_model=CollectionResponse,
    summary="Fetch market data for a symbol",
    description=(
        "Fetches historical market data from the requested source, normalizes the "
        "response, and returns the records for the requested ticker symbol."
    ),
    response_description="Normalized market data records for the requested symbol.",
    responses={
        200: {"description": "Market data fetched successfully."},
        401: {"description": "A valid bearer token is required."},
        404: {"description": "No data could be found for the requested symbol."},
        422: {"description": "The request body failed validation."},
        502: {"description": "The upstream market data provider returned an error."},
    },
)
def fetch_data(req: DataSourceRequest):
    records = collect_data(req)
    return CollectionResponse(
        symbol=req.symbol,
        records=len(records),
        data=records,
    )
