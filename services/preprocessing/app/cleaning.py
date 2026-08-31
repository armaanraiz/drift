from typing import List
from datetime import datetime
from .schemas import OHLCVRecord


def clean_records(records: List[OHLCVRecord]) -> List[OHLCVRecord]:
    # remove duplicate date
    deduped = {r.date: r for r in records}.values()

    cleaned = []
    for r in deduped:
        # skip invalid price
        if min(r.open, r.high, r.low, r.close) <= 0:
            continue

        # fix inconsistent OHLC
        high = max(r.open, r.close, r.high)
        low = min(r.open, r.close, r.low)

        cleaned.append(
            OHLCVRecord(
                date=r.date,
                open=float(r.open),
                high=float(high),
                low=float(low),
                close=float(r.close),
                volume=int(r.volume),
            )
        )

    # sort
    cleaned.sort(key=lambda r: datetime.strptime(r.date, "%Y-%m-%d"))
    return cleaned
