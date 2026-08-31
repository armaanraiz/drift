from unittest.mock import patch
from fastapi.testclient import TestClient

from services.data_retrieval.app.schemas import RetrievalResponse, PricePoint
from services.portfolio_optimizer.app.main import app

client = TestClient(app)

MOCK_RFR = 0.04


def _mock_prices(symbol: str, closes: list[float]) -> RetrievalResponse:
    """Build a fake RetrievalResponse for a symbol with given closing prices."""
    prices = [
        PricePoint(
            date=f"2024-01-{i + 2:02d}",
            open=c - 1,
            high=c + 1,
            low=c - 2,
            close=c,
            volume=1_000_000,
        )
        for i, c in enumerate(closes)
    ]
    return RetrievalResponse(symbol=symbol, records=len(prices), prices=prices)


def _side_effect_factory(price_map: dict[str, list[float]]):
    """Return a side_effect function that dispatches by symbol."""

    def side_effect(req):
        symbol = req.symbol.upper().strip()
        if symbol not in price_map:
            from fastapi import HTTPException

            raise HTTPException(status_code=404, detail=f"No data for {symbol}")
        return _mock_prices(symbol, price_map[symbol])

    return side_effect


def _patch_fetch_and_rfr():
    """Return stacked patches for fetch_price_history and get_risk_free_rate."""
    return (
        patch("services.portfolio_optimizer.app.service.fetch_price_history"),
        patch(
            "services.portfolio_optimizer.app.service.get_risk_free_rate",
            return_value=MOCK_RFR,
        ),
    )


US_PRICES = {
    "AAPL": [150, 152, 155, 153, 158, 160, 162, 159, 163, 165],
    "MSFT": [300, 305, 302, 308, 310, 315, 312, 318, 320, 325],
}

AUS_PRICES = {
    "BHP.AX": [45, 46, 44, 47, 48, 46, 49, 50, 48, 51],
    "TLS.AX": [4.0, 4.1, 4.05, 4.15, 4.2, 4.1, 4.25, 4.3, 4.2, 4.35],
}


# --- Happy path ---


def test_optimize_valid_us_request():
    patch_fetch, patch_rfr = _patch_fetch_and_rfr()
    with patch_fetch as mock_fetch, patch_rfr:
        mock_fetch.side_effect = _side_effect_factory(US_PRICES)

        res = client.post(
            "/optimize",
            json={"symbols": ["AAPL", "MSFT"], "risk_tolerance": 0.5},
        )

    assert res.status_code == 200
    data = res.json()
    assert data["symbols"] == ["AAPL", "MSFT"]
    assert data["market"] == "US"
    assert data["risk_tolerance"] == 0.5
    assert data["risk_free_rate"] == MOCK_RFR
    assert data["var_95"] >= 0

    weights = data["optimal_portfolio"]["weights"]
    assert abs(sum(weights.values()) - 1.0) < 0.01
    assert len(data["asset_stats"]) == 2
    assert len(data["efficient_frontier"]) > 0


def test_optimize_valid_aus_request():
    patch_fetch, patch_rfr = _patch_fetch_and_rfr()
    with patch_fetch as mock_fetch, patch_rfr:
        mock_fetch.side_effect = _side_effect_factory(AUS_PRICES)

        res = client.post(
            "/optimize",
            json={"symbols": ["BHP.AX", "TLS.AX"], "risk_tolerance": 0.5},
        )

    assert res.status_code == 200
    data = res.json()
    assert data["market"] == "AUS"
    assert abs(sum(data["optimal_portfolio"]["weights"].values()) - 1.0) < 0.01


def test_optimize_risk_tolerance_zero():
    patch_fetch, patch_rfr = _patch_fetch_and_rfr()
    with patch_fetch as mock_fetch, patch_rfr:
        mock_fetch.side_effect = _side_effect_factory(US_PRICES)

        res = client.post(
            "/optimize",
            json={"symbols": ["AAPL", "MSFT"], "risk_tolerance": 0.0},
        )

    assert res.status_code == 200
    data = res.json()
    assert abs(sum(data["optimal_portfolio"]["weights"].values()) - 1.0) < 0.01


def test_optimize_risk_tolerance_one():
    patch_fetch, patch_rfr = _patch_fetch_and_rfr()
    with patch_fetch as mock_fetch, patch_rfr:
        mock_fetch.side_effect = _side_effect_factory(US_PRICES)

        res = client.post(
            "/optimize",
            json={"symbols": ["AAPL", "MSFT"], "risk_tolerance": 1.0},
        )

    assert res.status_code == 200


def test_optimize_three_symbols():
    prices = {
        **US_PRICES,
        "GOOG": [130, 132, 135, 133, 136, 138, 140, 137, 141, 143],
    }
    patch_fetch, patch_rfr = _patch_fetch_and_rfr()
    with patch_fetch as mock_fetch, patch_rfr:
        mock_fetch.side_effect = _side_effect_factory(prices)

        res = client.post(
            "/optimize",
            json={"symbols": ["AAPL", "MSFT", "GOOG"], "risk_tolerance": 0.7},
        )

    assert res.status_code == 200
    data = res.json()
    assert len(data["asset_stats"]) == 3
    assert abs(sum(data["optimal_portfolio"]["weights"].values()) - 1.0) < 0.01


def test_optimize_user_provided_risk_free_rate():
    patch_fetch = patch("services.portfolio_optimizer.app.service.fetch_price_history")
    patch_rfr = patch(
        "services.portfolio_optimizer.app.service.get_risk_free_rate", return_value=0.05
    )
    with patch_fetch as mock_fetch, patch_rfr as mock_rfr:
        mock_fetch.side_effect = _side_effect_factory(US_PRICES)

        res = client.post(
            "/optimize",
            json={
                "symbols": ["AAPL", "MSFT"],
                "risk_tolerance": 0.5,
                "risk_free_rate": 0.05,
            },
        )

    assert res.status_code == 200
    assert res.json()["risk_free_rate"] == 0.05
    mock_rfr.assert_called_once_with("US", 0.05)


def test_var_95_is_non_negative():
    patch_fetch, patch_rfr = _patch_fetch_and_rfr()
    with patch_fetch as mock_fetch, patch_rfr:
        mock_fetch.side_effect = _side_effect_factory(US_PRICES)

        res = client.post(
            "/optimize",
            json={"symbols": ["AAPL", "MSFT"], "risk_tolerance": 0.5},
        )

    assert res.status_code == 200
    assert res.json()["var_95"] >= 0


# --- Validation errors ---


def test_optimize_single_symbol_returns_422():
    res = client.post(
        "/optimize",
        json={"symbols": ["AAPL"], "risk_tolerance": 0.5},
    )
    assert res.status_code == 422


def test_optimize_empty_symbols_returns_422():
    res = client.post(
        "/optimize",
        json={"symbols": [], "risk_tolerance": 0.5},
    )
    assert res.status_code == 422


def test_optimize_duplicate_symbols_returns_422():
    res = client.post(
        "/optimize",
        json={"symbols": ["AAPL", "AAPL"], "risk_tolerance": 0.5},
    )
    assert res.status_code == 422


def test_optimize_invalid_risk_tolerance_returns_422():
    res = client.post(
        "/optimize",
        json={"symbols": ["AAPL", "MSFT"], "risk_tolerance": 1.5},
    )
    assert res.status_code == 422


def test_optimize_negative_risk_tolerance_returns_422():
    res = client.post(
        "/optimize",
        json={"symbols": ["AAPL", "MSFT"], "risk_tolerance": -0.1},
    )
    assert res.status_code == 422


def test_optimize_bad_date_format_returns_422():
    res = client.post(
        "/optimize",
        json={"symbols": ["AAPL", "MSFT"], "start_date": "not-a-date"},
    )
    assert res.status_code == 422


def test_optimize_mixed_markets_returns_422():
    res = client.post(
        "/optimize",
        json={"symbols": ["AAPL", "BHP.AX"], "risk_tolerance": 0.5},
    )
    assert res.status_code == 422


# --- Error handling ---


def test_optimize_unknown_symbol_returns_404():
    patch_fetch, patch_rfr = _patch_fetch_and_rfr()
    with patch_fetch as mock_fetch, patch_rfr:
        from fastapi import HTTPException

        mock_fetch.side_effect = HTTPException(
            status_code=404, detail="No data for ZZZZZZ"
        )

        res = client.post(
            "/optimize",
            json={"symbols": ["AAPL", "ZZZZZZ"], "risk_tolerance": 0.5},
        )

    assert res.status_code == 404


def test_optimize_upstream_failure_returns_502():
    patch_fetch, patch_rfr = _patch_fetch_and_rfr()
    with patch_fetch as mock_fetch, patch_rfr:
        mock_fetch.side_effect = Exception("network error")

        res = client.post(
            "/optimize",
            json={"symbols": ["AAPL", "MSFT"], "risk_tolerance": 0.5},
        )

    assert res.status_code == 502
