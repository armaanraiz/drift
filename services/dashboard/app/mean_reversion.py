from typing import List
from .schemas import MeanReversionStatus, Portfolio


def compute_mean_reversion(portfolio: Portfolio) -> List[MeanReversionStatus]:
    """
    Dummy mean reversion classifier.
    """

    results = []

    for h in portfolio.holdings:
        results.append(
            MeanReversionStatus(
                symbol=h.symbol,
                status="green",
                deviation=0.05,
            )
        )

    return results
