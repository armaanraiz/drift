from unittest.mock import patch

from fastapi.testclient import TestClient
from services.dashboard.app.main import app

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200


@patch("services.dashboard.app.service.log_event")
@patch("services.dashboard.app.service.emit_application_metric")
def test_dashboard_generates_response(mock_metric, mock_log):
    res = client.post(
        "/dashboard",
        json={
            "holdings": [
                {"symbol": "AAPL", "quantity": 10, "price": 150.0},
                {"symbol": "TSLA", "quantity": 5, "price": 200.0},
            ]
        },
    )

    assert res.status_code == 200
    data = res.json()
    assert data["summary"]["total_value"] == 2500.0
    assert data["summary"]["inflation_adjusted_value"] == 2500.0
    assert len(data["correlations"]) == 2
    assert len(data["mean_reversion"]) == 2
    assert data["mean_reversion"][0]["symbol"] == "AAPL"
    assert data["mean_reversion"][1]["symbol"] == "TSLA"


@patch("services.dashboard.app.service.log_event")
@patch("services.dashboard.app.service.emit_application_metric")
def test_dashboard_with_inflation(mock_metric, mock_log):
    res = client.post(
        "/dashboard?inflation=true",
        json={
            "holdings": [
                {"symbol": "AAPL", "quantity": 10, "price": 100.0},
            ]
        },
    )

    assert res.status_code == 200
    data = res.json()
    assert data["summary"]["total_value"] == 1000.0
    assert data["summary"]["inflation_adjusted_value"] == 950.0


@patch("services.dashboard.app.service.log_event")
@patch("services.dashboard.app.service.emit_application_metric")
def test_dashboard_empty_portfolio(mock_metric, mock_log):
    res = client.post(
        "/dashboard",
        json={"holdings": []},
    )

    assert res.status_code == 200
    data = res.json()
    assert data["summary"]["total_value"] == 0.0
    assert data["correlations"] == [
        {"sector": "Technology", "correlation": 0.92, "risk_level": "High"},
        {"sector": "Energy", "correlation": 0.65, "risk_level": "Medium"},
    ]
    assert data["mean_reversion"] == []
