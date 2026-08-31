from unittest.mock import patch
import pandas as pd
from fastapi.testclient import TestClient
from services.data_collection.app.main import app

client = TestClient(app)


def _mock_history():
    return pd.DataFrame(
        {
            "Open": [150.0, 152.0],
            "High": [155.0, 157.0],
            "Low": [149.0, 151.0],
            "Close": [153.0, 156.0],
            "Volume": [1000000, 1200000],
        },
        index=pd.to_datetime(["2024-01-02", "2024-01-03"]),
    )


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


@patch("services.data_collection.app.service.yf.Ticker")
def test_fetch_valid_symbol(mock_ticker):
    mock_ticker.return_value.history.return_value = _mock_history()

    res = client.post(
        "/collection/fetch",
        json={
            "source": "yfinance",
            "symbol": "AAPL",
        },
    )

    assert res.status_code == 200
    data = res.json()
    assert data["symbol"] == "AAPL"
    assert data["records"] == 2
    assert len(data["data"]) == 2
    assert data["data"][0]["open"] == 150.0
    assert data["data"][0]["close"] == 153.0
    assert data["data"][0]["volume"] == 1000000


@patch("services.data_collection.app.service.yf.Ticker")
def test_fetch_with_date_range(mock_ticker):
    mock_ticker.return_value.history.return_value = _mock_history()

    res = client.post(
        "/collection/fetch",
        json={
            "source": "yfinance",
            "symbol": "AAPL",
            "start_date": "2024-01-01",
            "end_date": "2024-06-01",
        },
    )

    assert res.status_code == 200
    mock_ticker.return_value.history.assert_called_once_with(
        start="2024-01-01", end="2024-06-01"
    )


@patch("services.data_collection.app.service.yf.Ticker")
def test_fetch_unknown_ticker_returns_404(mock_ticker):
    mock_ticker.return_value.history.return_value = pd.DataFrame()

    res = client.post(
        "/collection/fetch",
        json={
            "source": "yfinance",
            "symbol": "ZZZZZZ",
        },
    )

    assert res.status_code == 404


@patch("services.data_collection.app.service.yf.Ticker")
def test_fetch_yfinance_error_returns_502(mock_ticker):
    mock_ticker.return_value.history.side_effect = Exception("network error")

    res = client.post(
        "/collection/fetch",
        json={
            "source": "yfinance",
            "symbol": "AAPL",
        },
    )

    assert res.status_code == 502


def test_fetch_empty_symbol_returns_422():
    res = client.post(
        "/collection/fetch",
        json={
            "source": "yfinance",
            "symbol": "",
        },
    )
    assert res.status_code == 422


def test_fetch_missing_symbol_returns_422():
    res = client.post(
        "/collection/fetch",
        json={
            "source": "yfinance",
        },
    )
    assert res.status_code == 422


def test_fetch_bad_date_format_returns_422():
    res = client.post(
        "/collection/fetch",
        json={
            "source": "yfinance",
            "symbol": "AAPL",
            "start_date": "not-a-date",
        },
    )
    assert res.status_code == 422


@patch("services.data_collection.app.service.yf.Ticker")
def test_symbol_gets_uppercased(mock_ticker):
    mock_ticker.return_value.history.return_value = _mock_history()

    res = client.post(
        "/collection/fetch",
        json={
            "source": "yfinance",
            "symbol": " aapl ",
        },
    )

    assert res.status_code == 200
    assert res.json()["symbol"] == "AAPL"
