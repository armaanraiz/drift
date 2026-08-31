from fastapi.testclient import TestClient
import pytest

from backend.db.models import Base
from backend.db.session import get_engine, reset_database_state
from services.replay.app.main import app
from services.replay.app.schemas import Candle

client = TestClient(app)


@pytest.fixture
def sqlite_database(tmp_path, monkeypatch):
    db_path = tmp_path / "drift-replay-test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite+pysqlite:///{db_path}")
    reset_database_state()
    Base.metadata.create_all(get_engine())
    yield
    reset_database_state()


def _candles():
    return [
        Candle(
            date="2024-01-02",
            open=100.0,
            high=101.0,
            low=99.0,
            close=100.0,
            volume=1000,
        ),
        Candle(
            date="2024-01-03",
            open=102.0,
            high=104.0,
            low=101.5,
            close=103.0,
            volume=1200,
        ),
        Candle(
            date="2024-01-04",
            open=98.0,
            high=99.0,
            low=97.0,
            close=98.0,
            volume=1300,
        ),
    ]


def _many_candles(count: int = 140):
    candles = []
    for index in range(count):
        base = 100 + index
        candles.append(
            Candle(
                date=f"2024-01-{(index % 28) + 1:02d}",
                open=float(base),
                high=float(base + 2),
                low=float(base - 2),
                close=float(base + 1),
                volume=1000 + index,
            )
        )
    return candles


@pytest.mark.usefixtures("sqlite_database")
def test_start_session_returns_initial_state(monkeypatch):
    monkeypatch.setattr(
        "services.replay.app.service._load_candles", lambda asset: _candles()
    )

    response = client.post("/playground/sessions/start", json={"asset": "AAPL"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "running"
    assert payload["asset"] == "AAPL"
    assert payload["current_index"] == 1
    assert len(payload["visible_candles"]) == 2


@pytest.mark.usefixtures("sqlite_database")
def test_replay_progresses_one_candle_per_advance(monkeypatch):
    monkeypatch.setattr(
        "services.replay.app.service._load_candles", lambda asset: _candles()
    )
    start = client.post("/playground/sessions/start", json={"asset": "AAPL"}).json()

    session_id = start["session_id"]
    advance_one = client.post(f"/playground/sessions/{session_id}/advance")
    assert advance_one.status_code == 200
    assert advance_one.json()["current_index"] == 2
    assert len(advance_one.json()["visible_candles"]) == 3


@pytest.mark.usefixtures("sqlite_database")
def test_trade_open_and_close_updates_pnl(monkeypatch):
    monkeypatch.setattr(
        "services.replay.app.service._load_candles", lambda asset: _candles()
    )
    start = client.post("/playground/sessions/start", json={"asset": "AAPL"}).json()
    session_id = start["session_id"]

    buy = client.post(
        f"/playground/sessions/{session_id}/trades",
        json={"side": "buy", "notional": 1000},
    )
    assert buy.status_code == 200
    assert buy.json()["position"]["size"] > 0

    client.post(f"/playground/sessions/{session_id}/advance")
    sell = client.post(
        f"/playground/sessions/{session_id}/trades",
        json={"side": "sell", "notional": 1000},
    )
    assert sell.status_code == 200

    payload = sell.json()
    assert payload["position"]["size"] == 0
    assert payload["realized_pnl"] != 0
    assert payload["summary"]["trade_count"] == 2


@pytest.mark.usefixtures("sqlite_database")
def test_pause_resume_and_end_summary(monkeypatch):
    monkeypatch.setattr(
        "services.replay.app.service._load_candles", lambda asset: _candles()
    )
    start = client.post("/playground/sessions/start", json={"asset": "AAPL"}).json()
    session_id = start["session_id"]

    paused = client.post(f"/playground/sessions/{session_id}/pause")
    assert paused.status_code == 200
    assert paused.json()["status"] == "paused"

    resumed = client.post(f"/playground/sessions/{session_id}/resume")
    assert resumed.status_code == 200
    assert resumed.json()["status"] == "running"

    ended = client.post(f"/playground/sessions/{session_id}/end")
    assert ended.status_code == 200
    assert ended.json()["status"] == "ended"
    assert "total_pnl" in ended.json()["summary"]


@pytest.mark.usefixtures("sqlite_database")
def test_limit_order_is_created_and_filled_on_advance(monkeypatch):
    monkeypatch.setattr(
        "services.replay.app.service._load_candles", lambda asset: _candles()
    )
    start = client.post("/playground/sessions/start", json={"asset": "AAPL"}).json()
    session_id = start["session_id"]

    limit_order = client.post(
        f"/playground/sessions/{session_id}/trades",
        json={
            "side": "buy",
            "order_type": "limit",
            "notional": 1000,
            "limit_price": 102,
        },
    )
    assert limit_order.status_code == 200
    assert len(limit_order.json()["pending_orders"]) == 1

    advanced = client.post(f"/playground/sessions/{session_id}/advance")
    assert advanced.status_code == 200
    payload = advanced.json()
    assert payload["position"]["size"] > 0
    assert len(payload["pending_orders"]) == 0


@pytest.mark.usefixtures("sqlite_database")
def test_update_controls_risk_and_realism(monkeypatch):
    monkeypatch.setattr(
        "services.replay.app.service._load_candles", lambda asset: _candles()
    )
    start = client.post("/playground/sessions/start", json={"asset": "AAPL"}).json()
    session_id = start["session_id"]

    controls = client.post(
        f"/playground/sessions/{session_id}/controls",
        json={"replay_speed_ms": 900, "seek_index": 1},
    )
    assert controls.status_code == 200
    assert controls.json()["replay_speed_ms"] == 900
    assert controls.json()["current_index"] == 1

    risk = client.patch(
        f"/playground/sessions/{session_id}/risk",
        json={
            "max_position_notional": 2000,
            "max_drawdown_pct": 10,
            "max_trades": 5,
            "auto_halt_on_risk": True,
        },
    )
    assert risk.status_code == 200
    assert risk.json()["risk_settings"]["max_trades"] == 5

    realism = client.patch(
        f"/playground/sessions/{session_id}/realism",
        json={"fee_bps": 5, "slippage_bps": 8, "latency_ticks": 1},
    )
    assert realism.status_code == 200
    assert realism.json()["realism_settings"]["fee_bps"] == 5


@pytest.mark.usefixtures("sqlite_database")
def test_progression_and_analytics_endpoints(monkeypatch):
    monkeypatch.setattr(
        "services.replay.app.service._load_candles", lambda asset: _candles()
    )
    start = client.post("/playground/sessions/start", json={"asset": "AAPL"}).json()
    session_id = start["session_id"]

    client.post(
        f"/playground/sessions/{session_id}/trades",
        json={"side": "buy", "notional": 1000},
    )
    client.post(f"/playground/sessions/{session_id}/advance")
    client.post(
        f"/playground/sessions/{session_id}/trades",
        json={"side": "sell", "notional": 1000},
    )

    analytics = client.get(f"/playground/sessions/{session_id}/analytics")
    assert analytics.status_code == 200
    assert "expectancy" in analytics.json()
    assert "equity_curve" in analytics.json()

    progression = client.get(f"/playground/sessions/{session_id}/progression")
    assert progression.status_code == 200
    assert "progression" in progression.json()


@pytest.mark.usefixtures("sqlite_database")
def test_start_session_uses_history_window_and_rolls_forward(monkeypatch):
    monkeypatch.setattr(
        "services.replay.app.service._load_candles", lambda asset: _many_candles()
    )

    start = client.post("/playground/sessions/start", json={"asset": "AAPL"})
    assert start.status_code == 200
    payload = start.json()
    assert payload["current_index"] == 59
    assert payload["start_index"] == 0
    assert len(payload["visible_candles"]) == 60

    session_id = payload["session_id"]
    for _ in range(35):
        advanced = client.post(f"/playground/sessions/{session_id}/advance")
        assert advanced.status_code == 200

    rolled = advanced.json()
    assert rolled["current_index"] == 94
    assert rolled["start_index"] == 5
    assert len(rolled["visible_candles"]) == 90


@pytest.mark.usefixtures("sqlite_database")
def test_take_profit_and_stop_loss_execute_during_replay(monkeypatch):
    candles = [
        Candle(
            date="2024-01-02",
            open=99.0,
            high=100.0,
            low=98.0,
            close=99.0,
            volume=1000,
        ),
        Candle(
            date="2024-01-03",
            open=100.0,
            high=101.0,
            low=99.0,
            close=100.0,
            volume=1100,
        ),
        Candle(
            date="2024-01-04",
            open=101.0,
            high=107.0,
            low=100.0,
            close=105.0,
            volume=1200,
        ),
        Candle(
            date="2024-01-05",
            open=104.0,
            high=104.5,
            low=94.0,
            close=95.0,
            volume=1300,
        ),
    ]
    monkeypatch.setattr(
        "services.replay.app.service._load_candles", lambda asset: candles
    )

    take_profit_start = client.post(
        "/playground/sessions/start", json={"asset": "AAPL"}
    )
    session_id = take_profit_start.json()["session_id"]
    bought = client.post(
        f"/playground/sessions/{session_id}/trades",
        json={
            "side": "buy",
            "notional": 1000,
            "stop_loss": 98,
            "take_profit": 106,
        },
    )
    assert bought.status_code == 200
    assert bought.json()["position"]["take_profit_price"] == 106

    advanced = client.post(f"/playground/sessions/{session_id}/advance")
    assert advanced.status_code == 200
    payload = advanced.json()
    assert payload["position"]["size"] == 0
    assert payload["trades"][-1]["trigger_reason"] == "take_profit"

    stop_loss_start = client.post("/playground/sessions/start", json={"asset": "AAPL"})
    stop_session_id = stop_loss_start.json()["session_id"]
    bought_stop = client.post(
        f"/playground/sessions/{stop_session_id}/trades",
        json={
            "side": "buy",
            "notional": 1000,
            "stop_loss": 98,
            "take_profit": 110,
        },
    )
    assert bought_stop.status_code == 200

    client.post(f"/playground/sessions/{stop_session_id}/advance")
    stopped = client.post(f"/playground/sessions/{stop_session_id}/advance")
    assert stopped.status_code == 200
    stop_payload = stopped.json()
    assert stop_payload["position"]["size"] == 0
    assert stop_payload["trades"][-1]["trigger_reason"] == "stop_loss"


@pytest.mark.usefixtures("sqlite_database")
def test_short_sell_without_existing_position_updates_pnl(monkeypatch):
    monkeypatch.setattr(
        "services.replay.app.service._load_candles", lambda asset: _candles()
    )
    start = client.post("/playground/sessions/start", json={"asset": "AAPL"}).json()
    session_id = start["session_id"]

    short_open = client.post(
        f"/playground/sessions/{session_id}/trades",
        json={"side": "sell", "notional": 1000},
    )
    assert short_open.status_code == 200
    short_state = short_open.json()
    assert short_state["position"]["size"] < 0
    assert short_state["position"]["entry_price"] is not None
    assert short_state["summary"]["trade_count"] == 1

    client.post(f"/playground/sessions/{session_id}/advance")
    cover = client.post(
        f"/playground/sessions/{session_id}/trades",
        json={"side": "buy", "notional": 1000},
    )
    assert cover.status_code == 200
    payload = cover.json()
    assert payload["position"]["size"] == 0
    assert payload["realized_pnl"] != 0
    assert payload["summary"]["trade_count"] == 2


@pytest.mark.usefixtures("sqlite_database")
def test_short_sell_with_take_profit_auto_exits(monkeypatch):
    candles = [
        Candle(
            date="2024-01-02", open=99.0, high=100.0, low=98.0, close=99.0, volume=1000
        ),
        Candle(
            date="2024-01-03",
            open=100.0,
            high=101.0,
            low=99.0,
            close=100.0,
            volume=1100,
        ),
        Candle(
            date="2024-01-04", open=101.0, high=101.5, low=92.0, close=93.0, volume=1200
        ),
        Candle(
            date="2024-01-05", open=93.0, high=94.0, low=92.0, close=93.0, volume=1300
        ),
    ]
    monkeypatch.setattr(
        "services.replay.app.service._load_candles", lambda asset: candles
    )

    start = client.post("/playground/sessions/start", json={"asset": "AAPL"}).json()
    session_id = start["session_id"]

    short = client.post(
        f"/playground/sessions/{session_id}/trades",
        json={
            "side": "sell",
            "notional": 1000,
            "stop_loss": 110,
            "take_profit": 95,
        },
    )
    assert short.status_code == 200
    assert short.json()["position"]["size"] < 0
    assert short.json()["position"]["take_profit_price"] == 95

    advanced = client.post(f"/playground/sessions/{session_id}/advance")
    assert advanced.status_code == 200
    payload = advanced.json()
    assert payload["position"]["size"] == 0
    assert payload["trades"][-1]["trigger_reason"] == "take_profit"
    assert payload["realized_pnl"] > 0
