from unittest.mock import patch
import pandas as pd
from fastapi.testclient import TestClient
from services.data_retrieval.app.main import app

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


@patch("services.data_collection.app.service.yf.Ticker")
def test_retrieve_valid_symbol(mock_ticker):
    mock_ticker.return_value.history.return_value = _mock_history()

    res = client.post("/retrieve", json={"symbol": "AAPL"})
    assert res.status_code == 200
    data = res.json()
    assert data["records"] == 2
    assert isinstance(data["prices"], list)
    assert len(data["prices"]) == 2

    first = data["prices"][0]
    assert first["open"] == 150.0
    assert first["close"] == 153.0
    assert first["volume"] == 1000000


@patch("services.data_collection.app.service.yf.Ticker")
def test_retrieve_with_date_range(mock_ticker):
    mock_ticker.return_value.history.return_value = _mock_history()

    res = client.post(
        "/retrieve",
        json={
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
def test_retrieve_unknown_ticker_returns_404(mock_ticker):
    mock_ticker.return_value.history.return_value = pd.DataFrame()

    res = client.post("/retrieve", json={"symbol": "ZZZZZZ"})
    assert res.status_code == 404


@patch("services.data_collection.app.service.yf.Ticker")
def test_retrieve_yfinance_error_returns_502(mock_ticker):
    mock_ticker.return_value.history.side_effect = Exception("network error")

    res = client.post("/retrieve", json={"symbol": "AAPL"})
    assert res.status_code == 502


def test_retrieve_empty_symbol_returns_422():
    res = client.post("/retrieve", json={"symbol": ""})
    assert res.status_code == 422


def test_retrieve_missing_symbol_returns_422():
    res = client.post("/retrieve", json={})
    assert res.status_code == 422


def test_retrieve_bad_date_format_returns_422():
    res = client.post(
        "/retrieve",
        json={
            "symbol": "AAPL",
            "start_date": "banana",
        },
    )
    assert res.status_code == 422


@patch("services.data_collection.app.service.yf.Ticker")
def test_symbol_gets_uppercased(mock_ticker):
    mock_ticker.return_value.history.return_value = _mock_history()

    res = client.post("/retrieve", json={"symbol": " tsla "})
    assert res.status_code == 200
    data = res.json()
    assert data["symbol"] == "TSLA"
    assert isinstance(data["prices"], list)
    assert data["prices"][0]["open"] == 150.0
