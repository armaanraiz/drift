import logging

import yfinance as yf
from fastapi import HTTPException

from backend.db.repository import upsert_price_history
from backend.observability import emit_application_metric, log_event

from .schemas import DataSourceRequest, OHLCVRecord


def _fetch_yfinance_history(req: DataSourceRequest):
    ticker = yf.Ticker(req.symbol)

    try:
        if req.start_date and req.end_date:
            return ticker.history(start=req.start_date, end=req.end_date)
        if req.start_date:
            return ticker.history(start=req.start_date)
        if req.end_date:
            return ticker.history(end=req.end_date)
        return ticker.history(period="1y")
    except Exception as e:
        emit_application_metric(
            "CollectionFailures",
            service="data_collection",
            operation="fetch_yfinance",
            properties={
                "symbol": req.symbol.upper().strip(),
                "reason": "upstream_error",
            },
        )
        log_event(
            "collection_upstream_failure",
            level=logging.WARNING,
            symbol=req.symbol.upper().strip(),
            source=req.source,
            error=str(e),
        )
        raise HTTPException(
            status_code=502, detail=f"Failed to fetch data from yfinance: {str(e)}"
        ) from e


def collect_data(req: DataSourceRequest) -> list[OHLCVRecord]:
    emit_application_metric(
        "CollectionRequests",
        service="data_collection",
        operation="collect_data",
        properties={"symbol": req.symbol.upper().strip(), "source": req.source},
    )
    data = _fetch_yfinance_history(req)

    if data.empty:
        emit_application_metric(
            "CollectionEmptyResults",
            service="data_collection",
            operation="collect_data",
            properties={"symbol": req.symbol.upper().strip(), "source": req.source},
        )
        raise HTTPException(
            status_code=404, detail=f"No data found for symbol '{req.symbol}'"
        )

    records = []
    for idx, row in data.iterrows():
        records.append(
            OHLCVRecord(
                date=idx.strftime("%Y-%m-%d"),
                open=round(row["Open"], 4),
                high=round(row["High"], 4),
                low=round(row["Low"], 4),
                close=round(row["Close"], 4),
                volume=int(row["Volume"]),
            )
        )

    upsert_price_history(req.symbol, records, source=req.source)
    emit_application_metric(
        "CollectionRecordsFetched",
        len(records),
        unit="Count",
        service="data_collection",
        operation="collect_data",
        properties={"symbol": req.symbol.upper().strip(), "source": req.source},
    )
    log_event(
        "collection_completed",
        symbol=req.symbol.upper().strip(),
        source=req.source,
        records=len(records),
    )

    return records
