from unittest.mock import patch

from fastapi.testclient import TestClient

from services.testing_service.app import checks
from services.testing_service.app.checks import CheckResult
from services.testing_service.app.config import get_default_base_url, normalize_base_url
from services.testing_service.app.main import app
from services.testing_service.app.reporting import (
    build_markdown_report,
    write_pdf_report,
)

client = TestClient(app)


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@patch("services.testing_service.app.main.run_local_checks")
def test_run_local_suite_writes_pdf_when_requested(mock_run_local, tmp_path):
    report_path = tmp_path / "local-report.md"
    pdf_path = tmp_path / "local-report.pdf"
    mock_run_local.return_value = [
        CheckResult(
            name="Unified API health check",
            passed=True,
            details="Passed",
            duration_seconds=0.12,
        )
    ]

    response = client.post(
        "/run/local",
        json={"report_path": str(report_path), "pdf_report_path": str(pdf_path)},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["pdf_report_path"] == str(pdf_path)
    assert pdf_path.read_bytes().startswith(b"%PDF-")


@patch("services.testing_service.app.main.run_local_checks")
def test_run_local_suite_returns_summary(mock_run_local, tmp_path):
    report_path = tmp_path / "local-report.md"
    mock_run_local.return_value = [
        CheckResult(
            name="Unified API health check",
            passed=True,
            details="Passed",
            duration_seconds=0.12,
        )
    ]

    response = client.post("/run/local", json={"report_path": str(report_path)})

    assert response.status_code == 200
    payload = response.json()
    assert payload["suite_name"] == "DRIFT Local Integration Suite"
    assert payload["success"] is True
    assert payload["passed"] == 1
    assert payload["report_path"] == str(report_path)
    assert report_path.exists()


@patch("services.testing_service.app.main.run_smoke_checks")
def test_run_smoke_suite_uses_base_url(mock_run_smoke, tmp_path):
    report_path = tmp_path / "smoke-report.md"
    mock_run_smoke.return_value = [
        CheckResult(
            name="Deployed health endpoint",
            passed=True,
            details="Passed",
            duration_seconds=0.08,
        )
    ]

    response = client.post(
        "/run/smoke",
        json={
            "base_url": "https://example.execute-api.ap-southeast-2.amazonaws.com/prod",
            "report_path": str(report_path),
        },
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["suite_name"] == "DRIFT Deployed Smoke Suite"
    assert payload["success"] is True
    mock_run_smoke.assert_called_once_with(
        "https://example.execute-api.ap-southeast-2.amazonaws.com/prod"
    )
    assert report_path.exists()


def test_build_markdown_includes_pytest_and_coverage_sections(tmp_path):
    junit = tmp_path / "out.xml"
    junit.write_text(
        '<?xml version="1.0" encoding="utf-8"?>'
        '<testsuites><testsuite name="pytest" tests="1" failures="0">'
        '<testcase classname="tests.demo" name="test_alpha" time="0.01" />'
        "</testsuite></testsuites>",
        encoding="utf-8",
    )
    cov = tmp_path / "cov.json"
    cov.write_text(
        '{"totals": {"percent_covered": 91.5, "percent_covered_display": "92", '
        '"covered_lines": 10, "num_statements": 11}, '
        '"files": {"a.py": {"summary": '
        '{"percent_covered": 80.0, "covered_lines": 8, "num_statements": 10}}}}',
        encoding="utf-8",
    )
    logf = tmp_path / "log.txt"
    logf.write_text("pytest: 1 passed\n", encoding="utf-8")

    md = build_markdown_report(
        "Suite",
        [
            CheckResult(
                name="Only check",
                passed=True,
                details="Passed",
                duration_seconds=0.01,
            )
        ],
        junit_xml_path=str(junit),
        coverage_json_path=str(cov),
        log_excerpt_path=str(logf),
    )

    assert "## Pytest (from JUnit XML)" in md
    assert "test_alpha" in md
    assert "## Coverage (pytest-cov JSON)" in md
    assert "## Log excerpt" in md


def test_write_pdf_report_creates_valid_pdf(tmp_path):
    pdf_path = tmp_path / "out.pdf"
    junit = tmp_path / "j.xml"
    junit.write_text(
        '<?xml version="1.0" encoding="utf-8"?>'
        '<testsuites><testsuite name="pytest" tests="1" failures="0">'
        '<testcase classname="pkg.mod" name="test_pdf_extra" time="0.02" />'
        "</testsuite></testsuites>",
        encoding="utf-8",
    )
    cov = tmp_path / "c.json"
    cov.write_text(
        '{"totals": {"percent_covered": 100.0, "percent_covered_display": "100", '
        '"covered_lines": 1, "num_statements": 1}, "files": {}}',
        encoding="utf-8",
    )
    write_pdf_report(
        str(pdf_path),
        "Test Suite",
        [
            CheckResult(
                name="Example check",
                passed=True,
                details="All good",
                duration_seconds=0.05,
            )
        ],
        metadata={"mode": "local"},
        junit_xml_path=str(junit),
        coverage_json_path=str(cov),
        log_excerpt_path=str(tmp_path / "missing.log"),
    )
    data = pdf_path.read_bytes()
    assert data.startswith(b"%PDF-")
    assert len(data) > 400


def test_build_markdown_report_includes_summary():
    report = build_markdown_report(
        "Testing Suite",
        [
            CheckResult(
                name="Check One",
                passed=True,
                details="Passed",
                duration_seconds=0.11,
                category="Area A",
                evidence_lines=("Step 1 ok",),
            ),
            CheckResult(
                name="Check Two",
                passed=False,
                details="Failed detail",
                duration_seconds=0.22,
                category="Area B",
                evidence_lines=("Tried step",),
            ),
        ],
        metadata={"mode": "local"},
    )

    assert "# Testing Suite" in report
    assert "- Passed: `1`" in report
    assert "- Failed: `1`" in report
    assert "## At-a-glance" in report
    assert "| Check Two | FAIL | 0.220 | Area B |" in report
    assert "## Detailed evidence (per check)" in report
    assert "### 2. Check Two" in report
    assert "- **Category:** Area B" in report
    assert "Step 1 ok" in report


@patch("services.testing_service.app.main.run_smoke_checks")
def test_run_smoke_suite_uses_default_base_url(mock_run_smoke):
    mock_run_smoke.return_value = [
        CheckResult(
            name="Deployed health endpoint",
            passed=True,
            details="Passed",
            duration_seconds=0.08,
        )
    ]

    response = client.post("/run/smoke", json={})

    assert response.status_code == 200
    mock_run_smoke.assert_called_once_with(
        "https://mezrprxisl.execute-api.ap-southeast-2.amazonaws.com/prod"
    )


def test_normalize_base_url_strips_health_suffix():
    assert (
        normalize_base_url(
            "https://mezrprxisl.execute-api.ap-southeast-2.amazonaws.com/prod/health"
        )
        == "https://mezrprxisl.execute-api.ap-southeast-2.amazonaws.com/prod"
    )
    assert (
        normalize_base_url(
            "https://mezrprxisl.execute-api.ap-southeast-2.amazonaws.com/prod/"
        )
        == "https://mezrprxisl.execute-api.ap-southeast-2.amazonaws.com/prod"
    )


def test_get_default_base_url_reads_env(monkeypatch):
    monkeypatch.setenv(
        "TESTING_SERVICE_BASE_URL",
        "https://example.execute-api.ap-southeast-2.amazonaws.com/prod/health",
    )
    assert (
        get_default_base_url()
        == "https://example.execute-api.ap-southeast-2.amazonaws.com/prod"
    )


def test_run_check_captures_failures():
    result = checks._run_check(
        "broken check", lambda: (_ for _ in ()).throw(ValueError("boom"))
    )

    assert result.name == "broken check"
    assert result.passed is False
    assert result.details == "boom"


def test_run_smoke_checks_with_fake_client(monkeypatch):
    class FakeResponse:
        def __init__(self, status_code, payload):
            self.status_code = status_code
            self._payload = payload

        def json(self):
            return self._payload

    class FakeClient:
        def __init__(self, *args, **kwargs):
            self.closed = False

        def get(self, path):
            if path == "/health":
                return FakeResponse(200, {"status": "ok"})
            if path == "/openapi.json":
                return FakeResponse(200, {"info": {"title": "DRIFT API"}})
            raise AssertionError(f"Unexpected path: {path}")

        def close(self):
            self.closed = True

    monkeypatch.setattr(checks.httpx, "Client", FakeClient)

    results = checks.run_smoke_checks("https://example.com/prod")

    assert len(results) == 2
    assert all(result.passed for result in results)


def test_run_local_checks_end_to_end():
    results = checks.run_local_checks()

    assert len(results) == 5
    assert all(result.passed for result in results)
    assert [result.name for result in results] == [
        "Unified API health check",
        "Authentication flow",
        "Collection flow",
        "Retrieval cache flow",
        "OpenAPI contract check",
    ]
    assert all(result.category for result in results)
    assert all(len(result.evidence_lines) >= 2 for result in results)
