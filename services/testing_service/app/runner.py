from __future__ import annotations

import argparse
import json
from pathlib import Path

from .checks import run_local_checks, run_smoke_checks, summarize_results
from .config import get_default_base_url
from .reporting import write_markdown_report, write_pdf_report


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run the DRIFT testing service suites."
    )
    parser.add_argument(
        "--mode",
        choices=("local", "smoke"),
        required=True,
        help="Select whether to run local integration checks or deployed smoke checks.",
    )
    parser.add_argument(
        "--base-url",
        help="Base URL for smoke tests. Defaults to TESTING_SERVICE_BASE_URL.",
    )
    parser.add_argument(
        "--report-path",
        help="Optional markdown report path to write after the suite completes.",
    )
    parser.add_argument(
        "--pdf-report-path",
        help="Optional PDF report path (styled artifact for Confluence / marking).",
    )
    parser.add_argument(
        "--json-report-path",
        help="Optional JSON path with full check payloads (category, evidence, timings).",
    )
    parser.add_argument(
        "--junit-path",
        help="Optional pytest JUnit XML; embedded into markdown/PDF when set.",
    )
    parser.add_argument(
        "--coverage-json-path",
        help="Optional pytest-cov coverage.json; embedded into markdown/PDF when set.",
    )
    parser.add_argument(
        "--log-excerpt-path",
        help="Optional text log file to append as an excerpt in markdown/PDF.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()

    if args.mode == "smoke":
        base_url = args.base_url or get_default_base_url()
        suite_name = "DRIFT Deployed Smoke Suite"
        results = run_smoke_checks(base_url)
        metadata = {"mode": "smoke", "base_url": base_url}
    else:
        suite_name = "DRIFT Local Integration Suite"
        results = run_local_checks()
        metadata = {"mode": "local"}

    if args.report_path:
        write_markdown_report(
            args.report_path,
            suite_name,
            results,
            metadata=metadata,
            junit_xml_path=args.junit_path,
            coverage_json_path=args.coverage_json_path,
            log_excerpt_path=args.log_excerpt_path,
        )
    if args.pdf_report_path:
        write_pdf_report(
            args.pdf_report_path,
            suite_name,
            results,
            metadata=metadata,
            junit_xml_path=args.junit_path,
            coverage_json_path=args.coverage_json_path,
            log_excerpt_path=args.log_excerpt_path,
        )

    summary = summarize_results(results)
    output = {
        "suite_name": suite_name,
        "report_path": args.report_path,
        "pdf_report_path": args.pdf_report_path,
        "json_report_path": args.json_report_path,
        "checks": [result.to_dict() for result in results],
        **summary,
    }
    if args.json_report_path:
        jp = Path(args.json_report_path)
        jp.parent.mkdir(parents=True, exist_ok=True)
        jp.write_text(json.dumps(output, indent=2), encoding="utf-8")
    print(json.dumps(output, indent=2))
    return 0 if summary["success"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
