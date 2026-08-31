from fastapi import APIRouter, Depends

from backend.auth import get_current_user
from .schemas import OptimizationRequest, OptimizationResponse
from .service import optimize_portfolio

router = APIRouter(dependencies=[Depends(get_current_user)])


@router.post(
    "/optimize",
    response_model=OptimizationResponse,
    summary="Optimize a portfolio using mean-variance analysis",
    description=(
        "Accepts a list of stock symbols and a risk tolerance parameter (0 = minimum "
        "variance, 1 = maximum Sharpe ratio). Returns the optimal asset allocation, "
        "per-asset statistics, and efficient frontier points."
    ),
    response_description="Optimal portfolio weights and efficient frontier.",
    responses={
        200: {"description": "Optimization completed successfully."},
        401: {"description": "A valid bearer token is required."},
        404: {"description": "No price data found for one or more symbols."},
        422: {"description": "The request body failed validation."},
        502: {"description": "The upstream market data provider returned an error."},
    },
)
def optimize(req: OptimizationRequest):
    return optimize_portfolio(req)
