from pydantic import BaseModel
from typing import List, Optional


class OHLCVRecord(BaseModel):
    date: str
    open: float
    high: float
    low: float
    close: float
    volume: int
    daily_return: Optional[float] = None
    spread: Optional[float] = None


class PreprocessRequest(BaseModel):
    records: List[OHLCVRecord]


class PreprocessResponse(BaseModel):
    records: List[OHLCVRecord]
