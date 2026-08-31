from __future__ import annotations

from fastapi import FastAPI
from pydantic import BaseModel, Field

from .checks import CheckResult, run_local_checks, run_smoke_checks, summarize_results
from .config import get_default_base_url
from .reporting import write_markdown_report, write_pdf_report

app = FastAPI(title="DRIFT - Testing Service", version="0.1.0")


class ReportRequest(BaseModel):
    report_path: str | None = Field(
        default=None,
        description="Optional path where a markdown report should be written.",
    )
    pdf_report_path: str | None = Field(
        default=None,
        description="Optional path where a PDF report should be written.",
    )


class SmokeRequest(ReportRequest):
    base_url: str = Field(
        default_factory=get_default_base_url,
        description="Base URL for the deployed API under test.",
    )


class CheckResultResponse(BaseModel):
    name: str
    passed: bool
    details: str
    duration_seconds: float
    category: str = ""
    evidence_lines: list[str] = Field(default_factory=list)


class RunResponse(BaseModel):
    suite_name: str
    success: bool
    total: int
    passed: int
    failed: int
    checks: list[CheckResultResponse]
    report_path: str | None = None
    pdf_report_path: str | None = None


def _build_response(
    suite_name: str,
    results: list[CheckResult],
    report_path: str | None = None,
    pdf_report_path: str | None = None,
    metadata: dict[str, str] | None = None,
) -> RunResponse:
    if report_path:
        write_markdown_report(report_path, suite_name, results, metadata=metadata)
    if pdf_report_path:
        write_pdf_report(pdf_report_path, suite_name, results, metadata=metadata)

    summary = summarize_results(results)
    return RunResponse(
        suite_name=suite_name,
        report_path=report_path,
        pdf_report_path=pdf_report_path,
        checks=[CheckResultResponse(**result.to_dict()) for result in results],
        **summary,
    )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/run/local", response_model=RunResponse)
def run_local_suite(payload: ReportRequest) -> RunResponse:
    suite_name = "DRIFT Local Integration Suite"
    results = run_local_checks()
    return _build_response(
        suite_name,
        results,
        report_path=payload.report_path,
        pdf_report_path=payload.pdf_report_path,
        metadata={"mode": "local"},
    )


@app.post("/run/smoke", response_model=RunResponse)
def run_smoke_suite(payload: SmokeRequest) -> RunResponse:
    suite_name = "DRIFT Deployed Smoke Suite"
    results = run_smoke_checks(payload.base_url)
    return _build_response(
        suite_name,
        results,
        report_path=payload.report_path,
        pdf_report_path=payload.pdf_report_path,
        metadata={"mode": "smoke", "base_url": payload.base_url},
    )
