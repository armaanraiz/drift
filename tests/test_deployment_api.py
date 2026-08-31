from unittest.mock import patch

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from backend.db.models import Base
from backend.db.session import get_engine, reset_database_state
from backend.main import app
from services.replay.app.schemas import Candle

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
    db_path = tmp_path / "drift-test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite+pysqlite:///{db_path}")
    reset_database_state()
    Base.metadata.create_all(get_engine())
    yield
    reset_database_state()


@pytest.fixture
def auth_headers(sqlite_database):
    response = client.post(
        "/auth/signup",
        json={
            "email": "tester@example.com",
            "password": "supersecret123",
            "full_name": "Test User",
        },
    )

    assert response.status_code == 201
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_unified_health_without_database(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("POSTGRES_HOST", raising=False)
    monkeypatch.delenv("POSTGRES_DB", raising=False)
    monkeypatch.delenv("POSTGRES_USER", raising=False)
    monkeypatch.delenv("POSTGRES_PASSWORD", raising=False)
    reset_database_state()

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "disabled"}


def test_auth_signup_and_profile(sqlite_database):
    signup_response = client.post(
        "/auth/signup",
        json={
            "email": "new.user@example.com",
            "password": "supersecret123",
            "full_name": "New User",
        },
    )

    assert signup_response.status_code == 201
    token = signup_response.json()["access_token"]

    profile_response = client.get(
        "/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert profile_response.status_code == 200
    assert profile_response.json()["email"] == "new.user@example.com"


def test_auth_login_success(sqlite_database):
    client.post(
        "/auth/signup",
        json={
            "email": "login.test@example.com",
            "password": "supersecret123",
            "full_name": "Login User",
        },
    )

    login_response = client.post(
        "/auth/login",
        json={
            "email": "login.test@example.com",
            "password": "supersecret123",
        },
    )

    assert login_response.status_code == 200
    assert "access_token" in login_response.json()
    assert login_response.json()["user"]["email"] == "login.test@example.com"


def test_auth_signup_duplicate_returns_409(sqlite_database):
    client.post(
        "/auth/signup",
        json={
            "email": "dupe@example.com",
            "password": "supersecret123",
            "full_name": "First User",
        },
    )

    duplicate_response = client.post(
        "/auth/signup",
        json={
            "email": "dupe@example.com",
            "password": "supersecret123",
            "full_name": "Second User",
        },
    )

    assert duplicate_response.status_code == 409


def test_auth_missing_token_returns_401(sqlite_database):
    response = client.get("/auth/me")
    assert response.status_code == 401


def test_auth_invalid_token_returns_401(sqlite_database):
    response = client.get(
        "/auth/me",
        headers={"Authorization": "Bearer invalid.token.here"},
    )
    assert response.status_code == 401


def test_request_errors_metric_emitted_on_4xx(sqlite_database):
    response = client.get("/auth/me")

    assert response.status_code == 401
    assert "x-request-id" in response.headers


@patch("services.data_collection.app.service.yf.Ticker")
def test_retrieve_uses_cached_database_data(mock_ticker, auth_headers):
    mock_ticker.return_value.history.return_value = _mock_history()

    first_response = client.post(
        "/retrieve",
        json={
            "symbol": "AAPL",
            "start_date": "2024-01-02",
            "end_date": "2024-01-03",
        },
        headers=auth_headers,
    )

    assert first_response.status_code == 200
    assert first_response.json()["records"] == 2

    mock_ticker.reset_mock()

    second_response = client.post(
        "/retrieve",
        json={
            "symbol": "AAPL",
            "start_date": "2024-01-02",
            "end_date": "2024-01-03",
        },
        headers=auth_headers,
    )

    assert second_response.status_code == 200
    assert second_response.json()["records"] == 2
    mock_ticker.assert_not_called()


@patch("services.data_collection.app.service.yf.Ticker")
def test_retrieve_refetches_stale_open_ended_cache(mock_ticker, auth_headers):
    mock_ticker.return_value.history.return_value = _mock_history()

    first = client.post(
        "/retrieve",
        json={"symbol": "GOOG"},
        headers=auth_headers,
    )

    assert first.status_code == 200
    assert first.json()["records"] == 2

    second = client.post(
        "/retrieve",
        json={"symbol": "GOOG"},
        headers=auth_headers,
    )

    assert second.status_code == 200
    assert mock_ticker.call_count >= 2


def test_replay_session_lifecycle(auth_headers, monkeypatch):
    candles = [
        Candle(
            date="2024-01-02",
            open=100.0,
            high=102.0,
            low=99.0,
            close=101.0,
            volume=1000,
        ),
        Candle(
            date="2024-01-03",
            open=102.0,
            high=103.0,
            low=100.0,
            close=102.0,
            volume=1200,
        ),
    ]
    monkeypatch.setattr(
        "services.replay.app.service._load_candles", lambda asset: candles
    )

    start_response = client.post(
        "/playground/sessions/start",
        json={"asset": "AAPL"},
        headers=auth_headers,
    )
    assert start_response.status_code == 200
    payload = start_response.json()
    session_id = payload["session_id"]
    assert payload["status"] == "running"

    pause_response = client.post(
        f"/playground/sessions/{session_id}/pause",
        headers=auth_headers,
    )
    assert pause_response.status_code == 200
    assert pause_response.json()["status"] == "paused"

    resume_response = client.post(
        f"/playground/sessions/{session_id}/resume",
        headers=auth_headers,
    )
    assert resume_response.status_code == 200
    assert resume_response.json()["status"] == "running"


def test_playground_extended_endpoints(auth_headers, monkeypatch):
    candles = [
        Candle(
            date="2024-01-02",
            open=100.0,
            high=102.0,
            low=99.0,
            close=101.0,
            volume=1000,
        ),
        Candle(
            date="2024-01-03",
            open=102.0,
            high=105.0,
            low=100.0,
            close=104.0,
            volume=1200,
        ),
    ]
    monkeypatch.setattr(
        "services.replay.app.service._load_candles", lambda asset: candles
    )

    start_response = client.post(
        "/playground/sessions/start",
        json={"asset": "AAPL", "watchlist": ["MSFT"]},
        headers=auth_headers,
    )
    assert start_response.status_code == 200
    session_id = start_response.json()["session_id"]

    controls_response = client.post(
        f"/playground/sessions/{session_id}/controls",
        json={"active_asset": "MSFT", "replay_speed_ms": 800},
        headers=auth_headers,
    )
    assert controls_response.status_code == 200
    assert controls_response.json()["active_asset"] == "MSFT"

    limit_response = client.post(
        f"/playground/sessions/{session_id}/trades",
        json={
            "side": "buy",
            "order_type": "limit",
            "notional": 1000,
            "limit_price": 101,
        },
        headers=auth_headers,
    )
    assert limit_response.status_code == 200
    order_id = limit_response.json()["pending_orders"][0]["id"]

    cancel_response = client.post(
        f"/playground/sessions/{session_id}/orders/{order_id}/cancel",
        json={"reason": "test"},
        headers=auth_headers,
    )
    assert cancel_response.status_code == 200

    analytics_response = client.get(
        f"/playground/sessions/{session_id}/analytics",
        headers=auth_headers,
    )
    assert analytics_response.status_code == 200
    assert "expectancy" in analytics_response.json()
