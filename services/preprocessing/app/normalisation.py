from typing import List, Optional
from .schemas import OHLCVRecord


def normalise_records(records: List[OHLCVRecord]) -> List[OHLCVRecord]:
    processed: List[OHLCVRecord] = []
    prev_close: Optional[float] = None

    for r in records:
        daily_return: Optional[float] = None
        if prev_close is not None and prev_close != 0:
            daily_return = (r.close - prev_close) / prev_close

        spread = r.high - r.low

        processed.append(
            OHLCVRecord(
                date=r.date,
                open=r.open,
                high=r.high,
                low=r.low,
                close=r.close,
                volume=r.volume,
                daily_return=daily_return,
                spread=spread,
            )
        )

        prev_close = r.close

    return processed
