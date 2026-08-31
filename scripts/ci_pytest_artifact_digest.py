#!/usr/bin/env python3
"""Build detailed markdown + JSON digests from pytest JUnit XML for CI artifacts."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

_ROOT = Path(__file__).resolve().parents[1]
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from services.testing_service.app.junit_digest import parse_junit_xml


def _write_markdown(data: dict[str, Any], out_md: Path) -> None:
    lines = [
        "# Pytest artifact digest",
        "",
        f"_Generated from `{data['source']}`._",
        "",
        "## Overall",
        "",
        f"- **Test cases listed:** {data['total_test_cases']}",
        f"- **Distinct modules / classes:** {data['distinct_modules']}",
        f"- **JUnit aggregate tests:** {data['totals']['tests']}",
        f"- **Failures:** {data['totals']['failures']}",
        f"- **Errors:** {data['totals']['errors']}",
        f"- **Skipped:** {data['totals']['skipped']}",
        f"- **Reported time (sum of suites):** {data['totals']['time']:.3f}s",
        "",
        "This file complements the single-row **testing service** integration suite: it lists "
        "**every pytest** `test_*` with module grouping so reviewers see full unit/integration coverage.",
        "",
        "## By module (classname)",
        "",
    ]

    for mod in data["modules"]:
        lines.append(f"### `{mod['classname']}`")
        lines.append("")
        lines.append(
            f"- Tests: **{mod['test_count']}** · failed: **{mod['failed_count']}** · "
            f"skipped: **{mod['skipped_count']}** · time: **{mod['time']}s**"
        )
        lines.append("")
        lines.append("| Test | Time (s) | Status |")
        lines.append("| --- | ---: | --- |")
        for t in mod["tests"]:
            if t["failed"]:
                status = "FAIL"
            elif t["skipped"]:
                status = "SKIP"
            else:
                status = "pass"
            msg = t["message"].replace("|", "\\|").replace("\n", " ")[:120]
            extra = f" `{msg}`" if msg else ""
            lines.append(f"| `{t['name']}` | {t['time']:.4f} | {status}{extra} |")
        lines.append("")

    out_md.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    if len(sys.argv) != 3:
        print(
            "Usage: ci_pytest_artifact_digest.py <junit.xml> <output_prefix>",
            file=sys.stderr,
        )
        return 2
    junit = Path(sys.argv[1])
    prefix = Path(sys.argv[2])
    if not junit.is_file():
        print(f"Missing JUnit file: {junit}", file=sys.stderr)
        return 1
    data = parse_junit_xml(junit)
    if data is None:
        print(f"Invalid JUnit file: {junit}", file=sys.stderr)
        return 1
    prefix.parent.mkdir(parents=True, exist_ok=True)
    _write_markdown(data, prefix.with_suffix(".md"))
    prefix.with_suffix(".json").write_text(
        json.dumps(data, indent=2),
        encoding="utf-8",
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
