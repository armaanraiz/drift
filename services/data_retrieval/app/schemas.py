from pydantic import BaseModel, field_validator
from datetime import date
from typing import Optional, List


class RetrievalRequest(BaseModel):
    symbol: str
    start_date: Optional[str] = None
    end_date: Optional[str] = None

    @field_validator("symbol")
    @classmethod
    def symbol_must_not_be_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("symbol must not be empty")
        return v.strip().upper()

    @field_validator("start_date", "end_date")
    @classmethod
    def validate_date_format(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        try:
            date.fromisoformat(v)
        except ValueError:
            raise ValueError("date must be in YYYY-MM-DD format")
        return v


class PricePoint(BaseModel):
    date: str
    open: float
    high: float
    low: float
    close: float
    volume: int
    daily_return: Optional[float] = None
    spread: Optional[float] = None


class RetrievalResponse(BaseModel):
    symbol: str
    records: int
    prices: List[PricePoint]


class SearchResult(BaseModel):
    symbol: str
    name: str
    exchange: str
    type: str


class QuoteResponse(BaseModel):
    symbol: str
    name: str
    current_price: float
    currency: str
