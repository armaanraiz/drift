from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fpdf import FPDF

from .checks import CheckResult, summarize_results
from .junit_digest import parse_junit_xml


def _escape_cell(value: str) -> str:
    return value.replace("|", "\\|").replace("\n", "<br>")


def _pdf_text(text: str, *, unicode_font: bool, max_len: int | None = None) -> str:
    safe = text.replace("\r\n", "\n").replace("\r", "\n").replace("\x00", "")
    if max_len is not None and len(safe) > max_len:
        return safe[: max_len - 1] + "..."
    if unicode_font:
        return safe
    return safe.encode("latin-1", errors="replace").decode("latin-1")


def _dejavu_dir_candidates() -> list[Path]:
    here = Path(__file__).resolve().parent.parent / "fonts"
    return [
        Path("/usr/share/fonts/truetype/dejavu"),
        here,
    ]


def _register_pdf_fonts(pdf: FPDF) -> str:
    """Return font family name: DejaVu (Unicode) or Helvetica (Latin-1)."""
    for base in _dejavu_dir_candidates():
        regular = base / "DejaVuSans.ttf"
        if not regular.is_file():
            continue
        bold = base / "DejaVuSans-Bold.ttf"
        oblique = base / "DejaVuSans-Oblique.ttf"
        bold_oblique = base / "DejaVuSans-BoldOblique.ttf"
        try:
            pdf.add_font("DejaVu", "", str(regular))
            pdf.add_font("DejaVu", "B", str(bold if bold.is_file() else regular))
            pdf.add_font("DejaVu", "I", str(oblique if oblique.is_file() else regular))
            pdf.add_font(
                "DejaVu",
                "BI",
                str(
                    bold_oblique
                    if bold_oblique.is_file()
                    else (bold if bold.is_file() else regular)
                ),
            )
            return "DejaVu"
        except (OSError, RuntimeError):
            continue
    return "Helvetica"


def _set_pdf_font(pdf: FPDF, family: str, style: str, size: float) -> None:
    if family == "Helvetica" and style == "BI":
        style = "B"
    pdf.set_font(family, style, size)


def _usable_width_mm(pdf: FPDF) -> float:
    """Width between margins; avoids multi_cell(0) when current x is past the tiles row."""
    return max(10.0, float(pdf.w - pdf.l_margin - pdf.r_margin))


def _parse_coverage_json(path: Path) -> dict[str, Any] | None:
    if not path.is_file():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return None
    totals = data.get("totals", {})
    rows: list[dict[str, Any]] = []
    for fname, finfo in data.get("files", {}).items():
        summary = finfo.get("summary", {})
        rows.append(
            {
                "path": fname,
                "percent": float(summary.get("percent_covered", 0) or 0),
                "covered": int(summary.get("covered_lines", 0) or 0),
                "statements": int(summary.get("num_statements", 0) or 0),
            }
        )
    rows.sort(key=lambda r: (r["percent"], r["path"]))
    return {
        "percent_covered": float(totals.get("percent_covered", 0) or 0),
        "percent_display": str(
            totals.get("percent_covered_display", totals.get("percent_covered", ""))
        ),
        "covered_lines": int(totals.get("covered_lines", 0) or 0),
        "num_statements": int(totals.get("num_statements", 0) or 0),
        "files": rows,
    }


def _extend_markdown_artifacts(
    lines: list[str],
    *,
    junit_xml_path: str | None,
    coverage_json_path: str | None,
    log_excerpt_path: str | None,
) -> None:
    if junit_xml_path:
        junit = parse_junit_xml(Path(junit_xml_path))
        if junit:
            lines.extend(
                [
                    "",
                    "## Pytest (from JUnit XML)",
                    "",
                    f"- Source: `{junit_xml_path}`",
                    f"- Test cases: **{junit['total_test_cases']}**",
                    f"- Modules / classes: **{junit['distinct_modules']}**",
                    f"- Failures: **{junit['totals']['failures']}** · skipped: **{junit['totals']['skipped']}**",
                    f"- Wall time (sum): **{junit['totals']['time']}s**",
                    "",
                ]
            )
            for mod in junit["modules"]:
                lines.append(f"### `{mod['classname']}`")
                lines.append("")
                for t in mod["tests"]:
                    st = "FAIL" if t["failed"] else ("SKIP" if t["skipped"] else "pass")
                    lines.append(
                        f"- `{t['name']}` — {st} — {t['time']}s"
                        + (
                            f" — {_escape_cell(t['message'][:200])}"
                            if t["message"]
                            else ""
                        )
                    )
                lines.append("")

    if coverage_json_path:
        cov = _parse_coverage_json(Path(coverage_json_path))
        if cov:
            lines.extend(
                [
                    "",
                    "## Coverage (pytest-cov JSON)",
                    "",
                    f"- Source: `{coverage_json_path}`",
                    f"- **Overall:** {cov['percent_display'] or cov['percent_covered']}% "
                    f"({cov['covered_lines']} / {cov['num_statements']} statements)",
                    "",
                    "| File | % | Covered / Stmts |",
                    "| --- | ---: | ---: |",
                ]
            )
            for row in cov["files"][:45]:
                short = row["path"]
                if len(short) > 70:
                    short = "…" + short[-68:]
                lines.append(
                    f"| `{_escape_cell(short)}` | {row['percent']:.1f} | "
                    f"{row['covered']} / {row['statements']} |"
                )
            if len(cov["files"]) > 45:
                lines.append(f"| … | | *{len(cov['files']) - 45} more files* |")
            lines.append("")

    if log_excerpt_path and Path(log_excerpt_path).is_file():
        raw = Path(log_excerpt_path).read_text(encoding="utf-8", errors="replace")
        if len(raw) > 12000:
            raw = "…(truncated)\n" + raw[-12000:]
        lines.extend(["", "## Log excerpt", "", "```", raw, "```", ""])


def build_markdown_report(
    suite_name: str,
    results: list[CheckResult],
    metadata: dict[str, str] | None = None,
    *,
    junit_xml_path: str | None = None,
    coverage_json_path: str | None = None,
    log_excerpt_path: str | None = None,
) -> str:
    summary = summarize_results(results)
    lines = [
        f"# {suite_name}",
        "",
        f"Generated at: {datetime.now(UTC).isoformat()}",
        "",
        "## Summary",
        "",
        f"- Success: `{summary['success']}`",
        f"- Total checks: `{summary['total']}`",
        f"- Passed: `{summary['passed']}`",
        f"- Failed: `{summary['failed']}`",
    ]

    if metadata:
        lines.extend(["", "## Metadata", ""])
        for key, value in metadata.items():
            lines.append(f"- {key}: `{value}`")

    lines.extend(
        [
            "",
            "## At-a-glance",
            "",
            "| Check | Result | Duration (s) | Category |",
            "| --- | --- | ---: | --- |",
        ]
    )

    for result in results:
        outcome = "PASS" if result.passed else "FAIL"
        cat = result.category or "—"
        lines.append(
            "| "
            f"{_escape_cell(result.name)} | "
            f"{outcome} | "
            f"{result.duration_seconds:.3f} | "
            f"{_escape_cell(cat)} |"
        )

    lines.extend(["", "## Detailed evidence (per check)", ""])

    for i, result in enumerate(results, start=1):
        outcome = "PASS" if result.passed else "FAIL"
        lines.append(f"### {i}. {result.name}")
        lines.append("")
        if result.category:
            lines.append(f"- **Category:** {result.category}")
        lines.append(
            f"- **Outcome:** {outcome} · {result.duration_seconds:.3f} s · detail: `{result.details}`"
        )
        if result.evidence_lines:
            lines.append("- **Evidence:**")
            for line in result.evidence_lines:
                lines.append(f"  - {_escape_cell(line)}")
        lines.append("")

    _extend_markdown_artifacts(
        lines,
        junit_xml_path=junit_xml_path,
        coverage_json_path=coverage_json_path,
        log_excerpt_path=log_excerpt_path,
    )

    return "\n".join(lines)


def write_markdown_report(
    path: str,
    suite_name: str,
    results: list[CheckResult],
    metadata: dict[str, str] | None = None,
    *,
    junit_xml_path: str | None = None,
    coverage_json_path: str | None = None,
    log_excerpt_path: str | None = None,
) -> None:
    report_path = Path(path)
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(
        build_markdown_report(
            suite_name,
            results,
            metadata=metadata,
            junit_xml_path=junit_xml_path,
            coverage_json_path=coverage_json_path,
            log_excerpt_path=log_excerpt_path,
        ),
        encoding="utf-8",
    )


class _DriftTestReportPdf(FPDF):
    drift_font_family: str = "Helvetica"

    def header(self) -> None:
        return

    def footer(self) -> None:
        self.set_y(-12)
        fam = getattr(self, "drift_font_family", "Helvetica")
        _set_pdf_font(self, fam, "", 8)
        self.set_text_color(148, 163, 184)
        self.cell(
            0,
            10,
            f"Page {self.page_no()}/{{nb}}  |  DRIFT testing service",
            align="C",
        )


def _pdf_break_if_low(pdf: FPDF, min_bottom_mm: float = 36.0) -> None:
    if pdf.get_y() > 297 - min_bottom_mm:
        pdf.add_page()


def _pdf_append_pytest(pdf: FPDF, fam: str, u: bool, junit: dict[str, Any]) -> None:
    uw = _usable_width_mm(pdf)
    _pdf_break_if_low(pdf, 50)
    _set_pdf_font(pdf, fam, "B", 12)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(
        0,
        7,
        _pdf_text("Pytest results (JUnit XML)", unicode_font=u),
        new_x="LMARGIN",
        new_y="NEXT",
    )
    _set_pdf_font(pdf, fam, "", 8)
    pdf.set_text_color(71, 85, 105)
    tot = junit["totals"]
    pdf.set_x(pdf.l_margin)
    pdf.multi_cell(
        uw,
        4,
        _pdf_text(
            f"Cases: {junit['total_test_cases']} · modules: {junit['distinct_modules']} · "
            f"failures: {tot['failures']} · skipped: {tot['skipped']} · time: {tot['time']}s",
            unicode_font=u,
        ),
    )
    pdf.ln(2)
    for mod in junit["modules"]:
        _pdf_break_if_low(pdf, 40)
        _set_pdf_font(pdf, fam, "B", 9)
        pdf.set_text_color(30, 41, 59)
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(uw, 4, _pdf_text(mod["classname"], unicode_font=u, max_len=200))
        _set_pdf_font(pdf, fam, "", 7)
        pdf.set_text_color(71, 85, 105)
        for t in mod["tests"]:
            _pdf_break_if_low(pdf, 12)
            st = "FAIL" if t["failed"] else ("SKIP" if t["skipped"] else "ok")
            line = f"  • {t['name'][:70]}  [{st}]  {t['time']}s"
            if t["message"]:
                line += f"  — {_pdf_text(t['message'][:120], unicode_font=u)}"
            pdf.set_x(16)
            pdf.multi_cell(178, 3.2, _pdf_text(line, unicode_font=u, max_len=300))
        pdf.ln(1)


def _pdf_append_coverage(pdf: FPDF, fam: str, u: bool, cov: dict[str, Any]) -> None:
    _pdf_break_if_low(pdf, 50)
    _set_pdf_font(pdf, fam, "B", 12)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(
        0,
        7,
        _pdf_text("Coverage (pytest-cov)", unicode_font=u),
        new_x="LMARGIN",
        new_y="NEXT",
    )
    _set_pdf_font(pdf, fam, "", 8)
    pdf.set_text_color(71, 85, 105)
    uw = _usable_width_mm(pdf)
    pdf.set_x(pdf.l_margin)
    pdf.multi_cell(
        uw,
        4,
        _pdf_text(
            f"Overall: {cov['percent_display'] or cov['percent_covered']}% — "
            f"{cov['covered_lines']} / {cov['num_statements']} statements",
            unicode_font=u,
        ),
    )
    pdf.ln(1)
    _set_pdf_font(pdf, fam, "B", 7)
    pdf.set_text_color(51, 65, 85)
    pdf.cell(95, 4, _pdf_text("File", unicode_font=u))
    pdf.cell(25, 4, "%", align="R")
    pdf.cell(40, 4, "cov / stmts", align="R", new_x="LMARGIN", new_y="NEXT")
    _set_pdf_font(pdf, fam, "", 6)
    for row in cov["files"][:35]:
        _pdf_break_if_low(pdf, 10)
        short = row["path"]
        if len(short) > 52:
            short = "…" + short[-50:]
        pdf.cell(95, 3.2, _pdf_text(short, unicode_font=u, max_len=120))
        pdf.cell(25, 3.2, f"{row['percent']:.1f}", align="R")
        pdf.cell(
            40,
            3.2,
            f"{row['covered']}/{row['statements']}",
            align="R",
            new_x="LMARGIN",
            new_y="NEXT",
        )
    if len(cov["files"]) > 35:
        pdf.set_x(pdf.l_margin)
        pdf.cell(
            uw,
            4,
            _pdf_text(f"… plus {len(cov['files']) - 35} more files", unicode_font=u),
        )


def _pdf_append_log(pdf: FPDF, fam: str, u: bool, text: str) -> None:
    _pdf_break_if_low(pdf, 50)
    _set_pdf_font(pdf, fam, "B", 12)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(
        0,
        7,
        _pdf_text("Log excerpt", unicode_font=u),
        new_x="LMARGIN",
        new_y="NEXT",
    )
    _set_pdf_font(pdf, fam, "", 6)
    pdf.set_text_color(55, 65, 81)
    pdf.set_x(pdf.l_margin)
    pdf.multi_cell(
        _usable_width_mm(pdf), 3, _pdf_text(text, unicode_font=u, max_len=20000)
    )


def write_pdf_report(
    path: str,
    suite_name: str,
    results: list[CheckResult],
    metadata: dict[str, str] | None = None,
    *,
    junit_xml_path: str | None = None,
    coverage_json_path: str | None = None,
    log_excerpt_path: str | None = None,
) -> None:
    """Write PDF: integration checks plus optional pytest, coverage, and log sections."""
    summary = summarize_results(results)
    generated = datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")

    pdf = _DriftTestReportPdf(orientation="P", unit="mm", format="A4")
    fam = _register_pdf_fonts(pdf)
    pdf.drift_font_family = fam
    u = fam == "DejaVu"

    pdf.set_margins(left=14, top=14, right=14)
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.alias_nb_pages()
    pdf.add_page()

    # Title band
    pdf.set_fill_color(15, 23, 42)
    pdf.rect(0, 0, 210, 44, style="F")
    pdf.set_y(12)
    _set_pdf_font(pdf, fam, "B", 22)
    pdf.set_text_color(248, 250, 252)
    pdf.cell(0, 9, "DRIFT", align="C", new_x="LMARGIN", new_y="NEXT")
    _set_pdf_font(pdf, fam, "", 10)
    pdf.set_text_color(148, 163, 184)
    pdf.cell(
        0,
        5,
        _pdf_text("Testing service report", unicode_font=u),
        align="C",
        new_x="LMARGIN",
        new_y="NEXT",
    )
    _set_pdf_font(pdf, fam, "B", 11)
    pdf.set_text_color(226, 232, 240)
    pdf.cell(
        0,
        6,
        _pdf_text(suite_name, unicode_font=u, max_len=120),
        align="C",
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.set_text_color(15, 23, 42)
    pdf.ln(14)

    _set_pdf_font(pdf, fam, "", 9)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(
        0,
        5,
        _pdf_text(f"Generated {generated}", unicode_font=u),
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.ln(5)

    tile_w = 43.0
    tile_h = 22.0
    gap = 3.0
    x0 = 14.0
    y0 = pdf.get_y()
    metrics = [
        ("Total", str(summary["total"]), (51, 65, 85)),
        ("Passed", str(summary["passed"]), (22, 163, 74)),
        ("Failed", str(summary["failed"]), (220, 38, 38)),
        ("Status", "PASS" if summary["success"] else "FAIL", (30, 64, 175)),
    ]
    for i, (label, value, rgb) in enumerate(metrics):
        x = x0 + i * (tile_w + gap)
        pdf.set_xy(x, y0)
        pdf.set_fill_color(248, 250, 252)
        pdf.set_draw_color(226, 232, 240)
        pdf.rect(x, y0, tile_w, tile_h, style="DF")
        pdf.set_xy(x + 4, y0 + 4)
        _set_pdf_font(pdf, fam, "", 8)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(tile_w - 8, 4, _pdf_text(label, unicode_font=u))
        pdf.set_xy(x + 4, y0 + 11)
        _set_pdf_font(pdf, fam, "B", 14)
        pdf.set_text_color(*rgb)
        pdf.cell(tile_w - 8, 8, _pdf_text(value, unicode_font=u, max_len=12))
    pdf.set_y(y0 + tile_h + 8)
    pdf.set_x(pdf.l_margin)
    pdf.set_text_color(15, 23, 42)

    if metadata:
        _set_pdf_font(pdf, fam, "B", 10)
        pdf.cell(
            0,
            6,
            _pdf_text("Run metadata", unicode_font=u),
            new_x="LMARGIN",
            new_y="NEXT",
        )
        _set_pdf_font(pdf, fam, "", 9)
        pdf.set_text_color(71, 85, 105)
        meta_w = _usable_width_mm(pdf)
        for key, value in metadata.items():
            pdf.set_x(pdf.l_margin)
            pdf.multi_cell(
                meta_w,
                5,
                _pdf_text(f"  {key}: {value}", unicode_font=u, max_len=400),
            )
        pdf.ln(2)
        pdf.set_text_color(15, 23, 42)

    _set_pdf_font(pdf, fam, "B", 11)
    pdf.cell(
        0,
        8,
        _pdf_text("Check results", unicode_font=u),
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.ln(2)

    inner_w = 182.0
    accent_w = 2.8

    for result in results:
        if pdf.get_y() > 258:
            pdf.add_page()

        x = 14.0
        w = inner_w
        pad = 5.0
        x_text = x + accent_w + pad
        name_w = w - accent_w - 2 * pad
        y0 = pdf.get_y() + 1.5

        pdf.set_xy(x_text, y0 + 3)
        _set_pdf_font(pdf, fam, "B", 10)
        pdf.set_text_color(15, 23, 42)
        pdf.multi_cell(name_w, 5, _pdf_text(result.name, unicode_font=u, max_len=500))

        pdf.set_x(x_text)
        _set_pdf_font(pdf, fam, "B", 9)
        if result.passed:
            pdf.set_text_color(22, 163, 74)
            outcome = "PASS"
        else:
            pdf.set_text_color(220, 38, 38)
            outcome = "FAIL"
        pdf.cell(22, 5, outcome)
        pdf.set_text_color(100, 116, 139)
        _set_pdf_font(pdf, fam, "", 9)
        pdf.cell(
            0,
            5,
            f"{result.duration_seconds:.3f} s",
            new_x="LMARGIN",
            new_y="NEXT",
        )

        pdf.set_x(x_text)
        if result.category:
            _set_pdf_font(pdf, fam, "I", 8)
            pdf.set_text_color(100, 116, 139)
            pdf.multi_cell(
                name_w, 4, _pdf_text(result.category, unicode_font=u, max_len=400)
            )
        _set_pdf_font(pdf, fam, "", 8)
        pdf.set_text_color(71, 85, 105)
        pdf.multi_cell(
            name_w, 4, _pdf_text(result.details, unicode_font=u, max_len=2000)
        )
        if result.evidence_lines:
            _set_pdf_font(pdf, fam, "B", 7)
            pdf.set_text_color(51, 65, 85)
            pdf.cell(
                0,
                4,
                _pdf_text("Evidence:", unicode_font=u),
                new_x="LMARGIN",
                new_y="NEXT",
            )
            pdf.set_x(x_text)
            _set_pdf_font(pdf, fam, "", 7)
            pdf.set_text_color(71, 85, 105)
            for ev in result.evidence_lines:
                pdf.set_x(x_text)
                pdf.multi_cell(
                    name_w,
                    3.5,
                    _pdf_text(f"  - {ev}", unicode_font=u, max_len=500),
                )

        y1 = pdf.get_y() + 3
        h = max(y1 - y0, 18.0)

        if result.passed:
            pdf.set_fill_color(34, 197, 94)
        else:
            pdf.set_fill_color(248, 113, 113)
        pdf.rect(x, y0, accent_w, h, style="F")

        pdf.set_draw_color(226, 232, 240)
        pdf.rect(x, y0, w, h, style="D")

        pdf.set_y(y0 + h + 4)

    junit = parse_junit_xml(Path(junit_xml_path)) if junit_xml_path else None
    if junit:
        _pdf_append_pytest(pdf, fam, u, junit)

    cov = _parse_coverage_json(Path(coverage_json_path)) if coverage_json_path else None
    if cov:
        _pdf_append_coverage(pdf, fam, u, cov)

    if log_excerpt_path and Path(log_excerpt_path).is_file():
        raw = Path(log_excerpt_path).read_text(encoding="utf-8", errors="replace")
        if len(raw) > 14000:
            raw = "…(truncated)\n" + raw[-14000:]
        _pdf_append_log(pdf, fam, u, raw)

    out = Path(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    pdf.output(str(out))
