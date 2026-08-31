from typing import List
from .schemas import SectorCorrelation, Portfolio


def compute_sector_correlations(portfolio: Portfolio) -> List[SectorCorrelation]:
    """
    Stub implementation.
    Implementation will compute correlations with sector ETFs.
    """

    return [
        SectorCorrelation(
            sector="Technology",
            correlation=0.92,
            risk_level="High",
        ),
        SectorCorrelation(
            sector="Energy",
            correlation=0.65,
            risk_level="Medium",
        ),
    ]
