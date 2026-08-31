from pydantic import BaseModel, field_validator
from typing import List, Optional


class CreatePortfolioRequest(BaseModel):
    name: str = "My Portfolio"

    @field_validator("name")
    @classmethod
    def name_must_not_be_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("portfolio name must not be empty")
        return v.strip()


class AddHoldingRequest(BaseModel):
    symbol: str
    quantity: float
    purchase_price: float
    purchase_date: Optional[str] = None

    @field_validator("symbol")
    @classmethod
    def symbol_must_not_be_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("symbol must not be empty")
        return v.strip().upper()

    @field_validator("quantity")
    @classmethod
    def quantity_must_be_positive(cls, v: float) -> float:
        if v <= 0:
            raise ValueError("quantity must be positive")
        return v

    @field_validator("purchase_price")
    @classmethod
    def price_must_be_positive(cls, v: float) -> float:
        if v <= 0:
            raise ValueError("purchase_price must be positive")
        return v

    @field_validator("purchase_date")
    @classmethod
    def validate_date_format(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        from datetime import date

        try:
            date.fromisoformat(v)
        except ValueError:
            raise ValueError("purchase_date must be in YYYY-MM-DD format")
        return v


class UpdateHoldingRequest(BaseModel):
    quantity: Optional[float] = None
    purchase_price: Optional[float] = None
    purchase_date: Optional[str] = None

    @field_validator("quantity")
    @classmethod
    def quantity_must_be_positive(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and v <= 0:
            raise ValueError("quantity must be positive")
        return v

    @field_validator("purchase_price")
    @classmethod
    def price_must_be_positive(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and v <= 0:
            raise ValueError("purchase_price must be positive")
        return v

    @field_validator("purchase_date")
    @classmethod
    def validate_date_format(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        from datetime import date

        try:
            date.fromisoformat(v)
        except ValueError:
            raise ValueError("purchase_date must be in YYYY-MM-DD format")
        return v


class AddStockRequest(BaseModel):
    """Simplified add-stock request — market is auto-detected from symbol."""

    symbol: str
    quantity: float
    purchase_price: float
    purchase_date: Optional[str] = None

    @field_validator("symbol")
    @classmethod
    def symbol_must_not_be_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("symbol must not be empty")
        return v.strip().upper()

    @field_validator("quantity")
    @classmethod
    def quantity_must_be_positive(cls, v: float) -> float:
        if v <= 0:
            raise ValueError("quantity must be positive")
        return v

    @field_validator("purchase_price")
    @classmethod
    def price_must_be_positive(cls, v: float) -> float:
        if v <= 0:
            raise ValueError("purchase_price must be positive")
        return v

    @field_validator("purchase_date")
    @classmethod
    def validate_date_format(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        from datetime import date

        try:
            date.fromisoformat(v)
        except ValueError:
            raise ValueError("purchase_date must be in YYYY-MM-DD format")
        return v


class HoldingResponse(BaseModel):
    id: int
    symbol: str
    quantity: float
    purchase_price: float
    purchase_date: Optional[str] = None


class PortfolioResponse(BaseModel):
    id: int
    name: str
    holdings: List[HoldingResponse]
