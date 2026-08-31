from .schemas import (
    Portfolio,
    DashboardResponse,
    DashboardSummary,
)
from backend.observability import emit_application_metric, log_event
from .inflation import adjust_for_inflation
from .correlations import compute_sector_correlations
from .mean_reversion import compute_mean_reversion


def generate_dashboard(
    portfolio: Portfolio, inflation: bool = False
) -> DashboardResponse:
    """
    Core dashboard logic.
    """

    emit_application_metric(
        "DashboardRequests",
        service="dashboard",
        operation="generate_dashboard",
        properties={"inflation": inflation},
    )
    emit_application_metric(
        "DashboardHoldingsCount",
        len(portfolio.holdings),
        unit="Count",
        service="dashboard",
        operation="generate_dashboard",
        properties={"inflation": inflation},
    )
    total_value = sum(h.quantity * h.price for h in portfolio.holdings)

    inflation_adjusted = adjust_for_inflation(total_value) if inflation else total_value

    correlations = compute_sector_correlations(portfolio)
    mean_reversion = compute_mean_reversion(portfolio)

    log_event(
        "dashboard_generated",
        holdings=len(portfolio.holdings),
        inflation=inflation,
        total_value=round(total_value, 2),
        inflation_adjusted_value=round(inflation_adjusted, 2),
    )

    return DashboardResponse(
        summary=DashboardSummary(
            total_value=total_value,
            inflation_adjusted_value=inflation_adjusted,
        ),
        correlations=correlations,
        mean_reversion=mean_reversion,
    )
