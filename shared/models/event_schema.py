from pydantic import BaseModel
from datetime import datetime


class Event(BaseModel):
    event_id: str
    event_type: str
    source: str
    timestamp: datetime
    entity: str
    value: float | None
    metadata: dict | None
