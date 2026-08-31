from __future__ import annotations

import os
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory
import time
from unittest.mock import patch

import httpx
import pandas as pd
from fastapi.testclient import TestClient

from backend.db.models import Base
from backend.db.session import get_engine, reset_database_state
from backend.main import app as backend_app


@dataclass
class CheckResult:
    name: str
    passed: bool
    details: str
    duration_seconds: float
    category: str = ""
    evidence_lines: tuple[str, ...] = ()

    def to_dict(self) -> dict[str, object]:
        return {
            "name": self.name,
            "passed": self.passed,
            "details": self.details,
            "duration_seconds": self.duration_seconds,
            "category": self.category,
            "evidence_lines": list(self.evidence_lines),
        }


def summarize_results(results: list[CheckResult]) -> dict[str, object]:
    passed = sum(1 for result in results if result.passed)
    failed = len(results) - passed
    return {
        "success": failed == 0,
        "total": len(results),
        "passed": passed,
        "failed": failed,
    }


def _mock_history() -> pd.DataFrame:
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


def _run_check(name: str, callback) -> CheckResult:
    start = time.perf_counter()
    try:
        callback()
    except (
        Exception
    ) as exc:  # pragma: no cover - exercised via failed checks in runtime
        return CheckResult(
            name=name,
            passed=False,
            details=str(exc),
            duration_seconds=round(time.perf_counter() - start, 3),
        )

    return CheckResult(
        name=name,
        passed=True,
        details="Passed",
        duration_seconds=round(time.perf_counter() - start, 3),
    )


def _run_check_meta(
    name: str,
    callback,
    *,
    category: str,
    evidence: tuple[str, ...],
) -> CheckResult:
    result = _run_check(name, callback)
    return CheckResult(
        name=result.name,
        passed=result.passed,
        details=result.details,
        duration_seconds=result.duration_seconds,
        category=category,
        evidence_lines=evidence,
    )


@contextmanager
def _isolated_database() -> None:
    tracked_env = {
        key: os.environ.get(key)
        for key in ("DATABASE_URL", "POSTGRES_HOST", "POSTGRES_DB", "POSTGRES_USER")
    }

    with TemporaryDirectory() as tmp_dir:
        db_path = Path(tmp_dir) / "testing-service.db"
        os.environ["DATABASE_URL"] = f"sqlite+pysqlite:///{db_path}"
        os.environ.pop("POSTGRES_HOST", None)
        os.environ.pop("POSTGRES_DB", None)
        os.environ.pop("POSTGRES_USER", None)

        reset_database_state()
        Base.metadata.create_all(get_engine())

        try:
            yield
        finally:
            reset_database_state()
            for key, value in tracked_env.items():
                if value is None:
                    os.environ.pop(key, None)
                else:
                    os.environ[key] = value


def run_local_checks() -> list[CheckResult]:
    with _isolated_database():
        client = TestClient(backend_app)
        state: dict[str, object] = {}
        results: list[CheckResult] = []

        def check_health() -> None:
            response = client.get("/health")
            assert response.status_code == 200
            assert response.json() == {"status": "ok", "database": "enabled"}

        def check_auth_flow() -> None:
            signup = client.post(
                "/auth/signup",
                json={
                    "email": "testing.service@example.com",
                    "password": "supersecret123",
                    "full_name": "Testing Service",
                },
            )
            assert signup.status_code == 201
            token = signup.json()["access_token"]
            state["headers"] = {"Authorization": f"Bearer {token}"}

            profile = client.get("/auth/me", headers=state["headers"])
            assert profile.status_code == 200
            assert profile.json()["email"] == "testing.service@example.com"

        def check_collection_flow() -> None:
            with patch("services.data_collection.app.service.yf.Ticker") as mock_ticker:
                mock_ticker.return_value.history.return_value = _mock_history()
                response = client.post(
                    "/collection/fetch",
                    json={"source": "yfinance", "symbol": "AAPL"},
                    headers=state["headers"],
                )

            assert response.status_code == 200
            payload = response.json()
            assert payload["symbol"] == "AAPL"
            assert payload["records"] == 2

        def check_retrieval_cache_flow() -> None:
            with patch("services.data_collection.app.service.yf.Ticker") as mock_ticker:
                mock_ticker.return_value.history.return_value = _mock_history()

                first = client.post(
                    "/retrieve",
                    json={
                        "symbol": "AAPL",
                        "start_date": "2024-01-02",
                        "end_date": "2024-01-03",
                    },
                    headers=state["headers"],
                )
                assert first.status_code == 200
                assert first.json()["records"] == 2

                mock_ticker.reset_mock()

                second = client.post(
                    "/retrieve",
                    json={
                        "symbol": "AAPL",
                        "start_date": "2024-01-02",
                        "end_date": "2024-01-03",
                    },
                    headers=state["headers"],
                )

            assert second.status_code == 200
            assert second.json()["records"] == 2
            mock_ticker.assert_not_called()

        def check_openapi_contract() -> None:
            response = client.get("/openapi.json")
            assert response.status_code == 200
            payload = response.json()
            assert payload["info"]["title"] == "DRIFT API"
            assert "/auth/signup" in payload["paths"]
            assert "/collection/fetch" in payload["paths"]
            assert "/retrieve" in payload["paths"]

        results.append(
            _run_check_meta(
                "Unified API health check",
                check_health,
                category="Unified API · availability & database wiring",
                evidence=(
                    "GET /health returns HTTP 200",
                    "JSON contains status ok and database enabled (SQLite in CI)",
                    "Uses TestClient against the same FastAPI app shape as Lambda",
                ),
            )
        )
        results.append(
            _run_check_meta(
                "Authentication flow",
                check_auth_flow,
                category="Unified API · auth & protected routes",
                evidence=(
                    "POST /auth/signup with email/password returns 201 and access_token",
                    "GET /auth/me with Bearer token returns 200 and correct email",
                    "Covers JWT issuance and authenticated header handling",
                ),
            )
        )
        results.append(
            _run_check_meta(
                "Collection flow",
                check_collection_flow,
                category="Unified API · data collection (mocked upstream)",
                evidence=(
                    "POST /collection/fetch with yfinance source and symbol AAPL",
                    "yfinance Ticker.history patched with deterministic OHLCV frame",
                    "Response reports symbol AAPL and record count 2",
                ),
            )
        )
        results.append(
            _run_check_meta(
                "Retrieval cache flow",
                check_retrieval_cache_flow,
                category="Unified API · retrieval & cache behaviour",
                evidence=(
                    "First POST /retrieve for AAPL date range persists rows and returns 2 records",
                    "Second identical POST returns same data without calling yfinance again",
                    "Validates cache path for repeated retrieval (mock not invoked twice)",
                ),
            )
        )
        results.append(
            _run_check_meta(
                "OpenAPI contract check",
                check_openapi_contract,
                category="Unified API · public contract",
                evidence=(
                    "GET /openapi.json returns 200",
                    "info.title is DRIFT API",
                    "Paths include /auth/signup, /collection/fetch, /retrieve",
                ),
            )
        )
        return results


def _smoke_get(client: httpx.Client, path: str) -> httpx.Response:
    """GET with retries for API Gateway throttling (HTTP 429)."""
    delay_s = 1.5
    last: httpx.Response | None = None
    for _ in range(6):
        last = client.get(path)
        if last.status_code != 429:
            return last
        time.sleep(delay_s)
        delay_s = min(delay_s * 1.5, 12.0)
    assert last is not None
    return last


def run_smoke_checks(base_url: str) -> list[CheckResult]:
    # Post-deploy smoke runs first request against a cold Lambda (VPC ENI + init can exceed 15s).
    # Match API Gateway integration max (30s) so we do not fail locally before the gateway does.
    client = httpx.Client(
        base_url=base_url.rstrip("/"), follow_redirects=True, timeout=30.0
    )
    results: list[CheckResult] = []

    def check_health() -> None:
        response = _smoke_get(client, "/health")
        assert response.status_code == 200
        assert response.json()["status"] == "ok"

    def check_openapi() -> None:
        response = _smoke_get(client, "/openapi.json")
        assert response.status_code == 200
        assert response.json()["info"]["title"] == "DRIFT API"

    try:
        results.append(
            _run_check_meta(
                "Deployed health endpoint",
                check_health,
                category="Deployed API · liveness",
                evidence=(
                    f"GET {base_url.rstrip('/')}/health over HTTPS",
                    "Expect 200 and JSON status ok",
                    "Catches API Gateway / Lambda / routing misconfiguration",
                ),
            )
        )
        results.append(
            _run_check_meta(
                "Deployed OpenAPI contract",
                check_openapi,
                category="Deployed API · contract exposure",
                evidence=(
                    f"GET {base_url.rstrip('/')}/openapi.json",
                    "Expect 200 and DRIFT API title in document",
                    "Confirms OpenAPI is published after deploy",
                ),
            )
        )
    finally:
        client.close()

    return results
