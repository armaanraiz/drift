from types import SimpleNamespace
from unittest.mock import patch

import pandas as pd
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from backend.auth import LoginRequest, SignupRequest, login, signup
from backend.db.models import Base
from backend.db.session import get_engine, reset_database_state
from backend.main import app
from backend.observability import emit_application_metric, log_event
from services.dashboard.app.schemas import Holding, Portfolio
from services.dashboard.app.service import generate_dashboard
from services.data_collection.app.schemas import DataSourceRequest
from services.data_collection.app.service import collect_data
from services.data_retrieval.app.schemas import RetrievalRequest
from services.data_retrieval.app.service import fetch_price_history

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


@pytest.fixture
def sqlite_database(tmp_path, monkeypatch):
    db_path = tmp_path / "drift-observability.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite+pysqlite:///{db_path}")
    reset_database_state()
    Base.metadata.create_all(get_engine())
    yield
    reset_database_state()


@patch("backend.observability._LOGGER.info")
def test_emit_application_metric_uses_cloudwatch_embedded_metric_format(mock_info):
    emit_application_metric(
        "CollectionRequests",
        service="data_collection",
        operation="collect_data",
        properties={"symbol": "AAPL"},
    )

    payload = mock_info.call_args.args[0]
    assert '"Namespace": "DRIFT/Application"' in payload
    assert '"CollectionRequests": 1' in payload
    assert '"Service": "data_collection"' in payload
    assert '"Operation": "collect_data"' in payload


@patch("backend.observability._LOGGER.log")
def test_log_event_serializes_structured_fields(mock_log):
    log_event("dashboard_generated", holdings=3, inflation=True)

    payload = mock_log.call_args.args[1]
    assert '"event": "dashboard_generated"' in payload
    assert '"holdings": 3' in payload
    assert '"inflation": true' in payload


@patch("backend.main.log_event")
@patch("backend.main.emit_application_metric")
def test_request_middleware_adds_request_id_and_metrics(mock_metric, mock_log):
    response = client.get("/health")

    assert response.status_code == 200
    assert "x-request-id" in response.headers
    metric_names = [call.args[0] for call in mock_metric.call_args_list]
    assert "RequestCount" in metric_names
    assert "RequestLatencyMs" in metric_names
    assert "HealthChecks" in metric_names
    assert mock_log.called


@patch("backend.auth.log_event")
@patch("backend.auth.emit_application_metric")
def test_login_failure_emits_observability(mock_metric, mock_log, sqlite_database):
    signup(
        SignupRequest(
            email="observer@example.com",
            password="supersecret123",
            full_name="Observer",
        )
    )
    with pytest.raises(HTTPException):
        login(LoginRequest(email="observer@example.com", password="wrongpassword123"))

    metric_names = [call.args[0] for call in mock_metric.call_args_list]
    assert "AuthSignupSuccess" in metric_names
    assert "AuthLoginFailure" in metric_names
    assert mock_log.called


@patch("services.data_collection.app.service.log_event")
@patch("services.data_collection.app.service.emit_application_metric")
@patch("services.data_collection.app.service.yf.Ticker")
def test_collection_service_emits_metrics(mock_ticker, mock_metric, mock_log):
    mock_ticker.return_value.history.return_value = _mock_history()

    records = collect_data(DataSourceRequest(source="yfinance", symbol="AAPL"))

    assert len(records) == 2
    metric_names = [call.args[0] for call in mock_metric.call_args_list]
    assert "CollectionRequests" in metric_names
    assert "CollectionRecordsFetched" in metric_names
    assert mock_log.called


@patch("services.data_retrieval.app.service.log_event")
@patch("services.data_retrieval.app.service.emit_application_metric")
@patch("services.data_retrieval.app.service.preprocess_records")
@patch("services.data_retrieval.app.service.has_price_history_gap")
@patch("services.data_retrieval.app.service.get_price_history")
def test_retrieval_service_emits_cache_metrics(
    mock_get_history,
    mock_has_gap,
    mock_preprocess,
    mock_metric,
    mock_log,
):
    mock_has_gap.return_value = False
    mock_get_history.return_value = [
        SimpleNamespace(
            date="2024-01-02",
            open=150.0,
            high=155.0,
            low=149.0,
            close=153.0,
            volume=1000000,
        )
    ]
    mock_preprocess.return_value = [
        SimpleNamespace(
            date="2024-01-02",
            open=150.0,
            high=155.0,
            low=149.0,
            close=153.0,
            volume=1000000,
            daily_return=0.01,
            spread=6.0,
        )
    ]

    response = fetch_price_history(RetrievalRequest(symbol="AAPL"))

    assert response.records == 1
    metric_names = [call.args[0] for call in mock_metric.call_args_list]
    assert "RetrievalRequests" in metric_names
    assert "RetrievalCacheHit" in metric_names
    assert "RetrievalRecordsReturned" in metric_names
    assert mock_log.called


@patch("services.dashboard.app.service.log_event")
@patch("services.dashboard.app.service.emit_application_metric")
@patch("services.dashboard.app.service.compute_mean_reversion")
@patch("services.dashboard.app.service.compute_sector_correlations")
@patch("services.dashboard.app.service.adjust_for_inflation")
def test_dashboard_service_emits_business_metrics(
    mock_adjust_inflation,
    mock_sector_correlations,
    mock_mean_reversion,
    mock_metric,
    mock_log,
):
    mock_adjust_inflation.return_value = 210.0
    mock_sector_correlations.return_value = []
    mock_mean_reversion.return_value = []

    response = generate_dashboard(
        Portfolio(holdings=[Holding(symbol="AAPL", quantity=2, price=100.0)]),
        inflation=True,
    )

    assert response.summary.total_value == 200.0
    metric_names = [call.args[0] for call in mock_metric.call_args_list]
    assert "DashboardRequests" in metric_names
    assert "DashboardHoldingsCount" in metric_names
    assert mock_log.called
