from pydantic import BaseModel, field_validator, model_validator
from typing import List, Optional


class OptimizationRequest(BaseModel):
    symbols: List[str]
    risk_tolerance: float = 0.5
    risk_free_rate: Optional[float] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None

    @field_validator("symbols")
    @classmethod
    def symbols_must_have_at_least_two(cls, v: List[str]) -> List[str]:
        cleaned = [s.strip().upper() for s in v if s.strip()]
        if len(cleaned) < 2:
            raise ValueError(
                "at least 2 symbols are required for portfolio optimization"
            )
        if len(cleaned) != len(set(cleaned)):
            raise ValueError("duplicate symbols are not allowed")
        return cleaned

    @field_validator("risk_tolerance")
    @classmethod
    def risk_tolerance_must_be_valid(cls, v: float) -> float:
        if not 0.0 <= v <= 1.0:
            raise ValueError("risk_tolerance must be between 0.0 and 1.0")
        return v

    @field_validator("start_date", "end_date")
    @classmethod
    def validate_date_format(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        from datetime import date

        try:
            date.fromisoformat(v)
        except ValueError:
            raise ValueError("date must be in YYYY-MM-DD format")
        return v

    @model_validator(mode="after")
    def symbols_must_be_same_market(self):
        aus = [s for s in self.symbols if s.endswith(".AX")]
        us = [s for s in self.symbols if not s.endswith(".AX")]
        if aus and us:
            raise ValueError(
                "Cannot mix Australian (.AX) and US symbols in the same portfolio. "
                f"AUS: {aus}, US: {us}"
            )
        return self

    @property
    def market(self) -> str:
        if self.symbols[0].endswith(".AX"):
            return "AUS"
        return "US"


class AssetStats(BaseModel):
    symbol: str
    expected_annual_return: float
    annual_volatility: float
    weight: float


class EfficientFrontierPoint(BaseModel):
    expected_return: float
    volatility: float
    sharpe_ratio: float
    weights: dict[str, float]


class OptimizationResponse(BaseModel):
    symbols: List[str]
    market: str
    risk_tolerance: float
    risk_free_rate: float
    var_95: float
    optimal_portfolio: EfficientFrontierPoint
    asset_stats: List[AssetStats]
    efficient_frontier: List[EfficientFrontierPoint]
