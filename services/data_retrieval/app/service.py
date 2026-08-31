import httpx
import yfinance as yf
from fastapi import HTTPException

from backend.db.repository import get_price_history, has_price_history_gap
from backend.observability import emit_application_metric, log_event
from services.data_collection.app.schemas import DataSourceRequest
from services.data_collection.app.service import collect_data

from .schemas import (
    RetrievalRequest,
    PricePoint,
    RetrievalResponse,
    SearchResult,
    QuoteResponse,
)
from services.preprocessing.app.service import preprocess_records
from services.preprocessing.app.schemas import OHLCVRecord


def fetch_price_history(req: RetrievalRequest) -> RetrievalResponse:
    emit_application_metric(
        "RetrievalRequests",
        service="data_retrieval",
        operation="fetch_price_history",
        properties={"symbol": req.symbol.upper().strip()},
    )
    cached_rows = get_price_history(
        req.symbol,
        start_date=req.start_date,
        end_date=req.end_date,
    )

    if not cached_rows or has_price_history_gap(
        req.symbol,
        start_date=req.start_date,
        end_date=req.end_date,
    ):
        emit_application_metric(
            "RetrievalCacheMiss",
            service="data_retrieval",
            operation="fetch_price_history",
            properties={"symbol": req.symbol.upper().strip()},
        )
        collected_rows = collect_data(
            DataSourceRequest(
                source="yfinance",
                symbol=req.symbol,
                start_date=req.start_date,
                end_date=req.end_date,
            )
        )
        raw_records = [
            OHLCVRecord(
                date=row.date,
                open=row.open,
                high=row.high,
                low=row.low,
                close=row.close,
                volume=row.volume,
            )
            for row in collected_rows
        ]
    else:
        emit_application_metric(
            "RetrievalCacheHit",
            service="data_retrieval",
            operation="fetch_price_history",
            properties={"symbol": req.symbol.upper().strip()},
        )
        raw_records = [
            OHLCVRecord(
                date=row.date,
                open=row.open,
                high=row.high,
                low=row.low,
                close=row.close,
                volume=row.volume,
            )
            for row in cached_rows
        ]

    if not raw_records:
        emit_application_metric(
            "RetrievalEmptyResults",
            service="data_retrieval",
            operation="fetch_price_history",
            properties={"symbol": req.symbol.upper().strip()},
        )
        raise HTTPException(
            status_code=404, detail=f"No data found for symbol '{req.symbol}'"
        )

    processed_records = preprocess_records(raw_records)

    prices = [
        PricePoint(
            date=r.date,
            open=r.open,
            high=r.high,
            low=r.low,
            close=r.close,
            volume=r.volume,
            daily_return=r.daily_return,
            spread=r.spread,
        )
        for r in processed_records
    ]

    emit_application_metric(
        "RetrievalRecordsReturned",
        len(processed_records),
        unit="Count",
        service="data_retrieval",
        operation="fetch_price_history",
        properties={"symbol": req.symbol.upper().strip()},
    )
    log_event(
        "retrieval_completed",
        symbol=req.symbol.upper().strip(),
        records=len(processed_records),
    )

    return RetrievalResponse(
        symbol=req.symbol.upper().strip(),
        records=len(processed_records),
        prices=prices,
    )


_YAHOO_AUTOCOMPLETE_URL = "https://query2.finance.yahoo.com/v1/finance/search"


def search_symbols(query: str, limit: int = 8) -> list[SearchResult]:
    """Search for ticker symbols using Yahoo Finance autocomplete."""
    try:
        resp = httpx.get(
            _YAHOO_AUTOCOMPLETE_URL,
            params={
                "q": query,
                "quotesCount": limit,
                "newsCount": 0,
                "listsCount": 0,
            },
            headers={"User-Agent": "Mozilla/5.0"},
            timeout=5.0,
        )
        resp.raise_for_status()
        data = resp.json()
    except Exception:
        return []

    # US exchanges + Australian exchange codes from Yahoo Finance
    us_exchanges = {
        "NMS",  # NASDAQ
        "NYQ",  # NYSE
        "NGM",  # NASDAQ Global Market
        "NCM",  # NASDAQ Capital Market
        "PCX",  # NYSE Arca
        "BTS",  # BATS
        "NYS",  # NYSE alternate code
    }
    aus_exchanges = {
        "ASX",  # Australian Securities Exchange
        "AX",  # ASX alternate code
    }
    allowed_exchanges = us_exchanges | aus_exchanges

    results: list[SearchResult] = []
    for quote in data.get("quotes", []):
        symbol = quote.get("symbol", "")
        name = quote.get("shortname") or quote.get("longname") or ""
        exchange = quote.get("exchange", "")
        quote_type = quote.get("quoteType", "")
        if symbol and quote_type in ("EQUITY", "ETF") and exchange in allowed_exchanges:
            market = "AUS" if exchange in aus_exchanges else "US"
            results.append(
                SearchResult(
                    symbol=symbol,
                    name=name,
                    exchange=f"{exchange} ({market})",
                    type=quote_type,
                )
            )
    return results


def get_quote(symbol: str) -> QuoteResponse:
    """Get current price for a symbol using yfinance."""
    try:
        ticker = yf.Ticker(symbol)
        info = ticker.fast_info
        current_price = getattr(info, "last_price", None)
        if current_price is None:
            raise ValueError("No price data")
        currency = getattr(info, "currency", "USD") or "USD"
    except Exception as exc:
        raise HTTPException(
            status_code=404,
            detail=f"Could not fetch quote for '{symbol}'",
        ) from exc

    # Get the company name from info dict
    try:
        full_info = ticker.info
        name = full_info.get("shortName") or full_info.get("longName") or symbol
    except Exception:
        name = symbol

    return QuoteResponse(
        symbol=symbol.upper().strip(),
        name=name,
        current_price=round(float(current_price), 2),
        currency=currency,
    )
