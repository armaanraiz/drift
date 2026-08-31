import io
import os

import pandas as pd
import requests
import yfinance as yf
from fastapi import HTTPException

RBA_URL = "https://www.rba.gov.au/statistics/tables/xls/f02hist.xlsx"
RBA_CACHE_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
RBA_CACHE_PATH = os.path.join(RBA_CACHE_DIR, "f02hist.xlsx")


def _download_rba_data() -> bytes:
    """Download the RBA bond yield spreadsheet."""
    try:
        response = requests.get(RBA_URL, timeout=15)
        response.raise_for_status()
        return response.content
    except requests.RequestException as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to fetch RBA risk-free rate data: {exc}",
        )


def _parse_rba_data(content: bytes) -> pd.DataFrame:
    """Parse the RBA spreadsheet and return a DataFrame of bond yields."""
    df = pd.read_excel(
        io.BytesIO(content),
        skiprows=11,
        engine="openpyxl",
    )
    # Drop trailing columns that aren't bond yields
    # Keep Date + 2Y, 3Y, 5Y, 10Y columns
    df = df.iloc[:, :5]
    df.columns = ["Date", "2Y", "3Y", "5Y", "10Y"]
    df["Date"] = pd.to_datetime(df["Date"])
    df.set_index("Date", inplace=True)
    df = df.apply(pd.to_numeric, errors="coerce")
    return df.dropna()


def fetch_aus_risk_free_rate(maturity: str = "10Y") -> float:
    """Fetch the latest AUS government bond yield from the RBA.

    Returns an annualised rate (e.g. 0.04 for 4%).
    """
    content = _download_rba_data()
    df = _parse_rba_data(content)

    if maturity not in df.columns:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid maturity '{maturity}'. Choose from: {list(df.columns)}",
        )

    latest_rate = df[maturity].dropna().iloc[-1]
    # RBA rates are in percentage points (e.g. 4.1 = 4.1%)
    # Convert semi-annual bond yield to annual: (1 + r/200)^2 - 1
    annual_rate = (1 + latest_rate / 200) ** 2 - 1
    return float(annual_rate)


def fetch_us_risk_free_rate() -> float:
    """Fetch the latest US 13-week T-bill rate from yfinance (^IRX).

    Returns an annualised rate (e.g. 0.04 for 4%).
    """
    try:
        ticker = yf.Ticker("^IRX")
        hist = ticker.history(period="5d")
        if hist.empty:
            raise ValueError("No data returned for ^IRX")
        # ^IRX is quoted as an annualised percentage (e.g. 4.2 = 4.2%)
        latest_rate = hist["Close"].dropna().iloc[-1]
        return float(latest_rate / 100)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to fetch US risk-free rate: {exc}",
        )


def get_risk_free_rate(market: str, override: float | None = None) -> float:
    """Get the risk-free rate for the given market.

    Args:
        market: "US" or "AUS"
        override: If provided, use this value directly.

    Returns:
        Annualised risk-free rate as a decimal (e.g. 0.04).
    """
    if override is not None:
        return override

    if market == "AUS":
        return fetch_aus_risk_free_rate()
    return fetch_us_risk_free_rate()
