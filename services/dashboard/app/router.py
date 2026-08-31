from fastapi import APIRouter, Depends

from backend.auth import get_current_user

from .schemas import DashboardResponse, Portfolio
from .service import generate_dashboard

router = APIRouter(dependencies=[Depends(get_current_user)])


@router.post(
    "/dashboard",
    response_model=DashboardResponse,
    summary="Generate portfolio dashboard analytics",
    description=(
        "Analyzes the submitted portfolio and returns the data needed to render "
        "the DRIFT dashboard, including derived analytics and optional inflation handling."
    ),
    response_description="Dashboard-ready analytics for the submitted portfolio.",
    responses={
        200: {"description": "Dashboard analytics generated successfully."},
        401: {"description": "A valid bearer token is required."},
        422: {"description": "The request body or query parameters failed validation."},
    },
)
def dashboard(portfolio: Portfolio, inflation: bool = False):
    """
    Main endpoint powering the dashboard.
    """
    return generate_dashboard(portfolio, inflation)
