from pydantic import BaseModel
from typing import List


class Holding(BaseModel):
    symbol: str
    quantity: float
    price: float


class Portfolio(BaseModel):
    holdings: List[Holding]


class DashboardSummary(BaseModel):
    total_value: float
    inflation_adjusted_value: float


class SectorCorrelation(BaseModel):
    sector: str
    correlation: float
    risk_level: str


class MeanReversionStatus(BaseModel):
    symbol: str
    status: str
    deviation: float


class DashboardResponse(BaseModel):
    summary: DashboardSummary
    correlations: List[SectorCorrelation]
    mean_reversion: List[MeanReversionStatus]
