"""Parse pytest JUnit XML into a structured digest (shared by CI script and PDF reports)."""

from __future__ import annotations

import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path
from typing import Any


def _local_tag(tag: str) -> str:
    if "}" in tag:
        return tag.rsplit("}", 1)[-1]
    return tag


def parse_junit_xml(path: Path) -> dict[str, Any] | None:
    """Return digest dict or None if file missing / invalid."""
    if not path.is_file():
        return None
    try:
        tree = ET.parse(path)
    except ET.ParseError:
        return None
    root = tree.getroot()
    cases: list[dict[str, Any]] = []

    for el in root.iter():
        if _local_tag(el.tag) != "testcase":
            continue
        classname = el.attrib.get("classname", "(no class)")
        name = el.attrib.get("name", "(no name)")
        time_s = float(el.attrib.get("time", 0) or 0.0)
        failed = False
        skipped = False
        message = ""
        for child in el:
            ct = _local_tag(child.tag)
            if ct == "failure":
                failed = True
                message = (child.attrib.get("message") or child.text or "").strip()
            elif ct == "error":
                failed = True
                message = (child.attrib.get("message") or child.text or "").strip()
            elif ct == "skipped":
                skipped = True
        cases.append(
            {
                "classname": classname,
                "name": name,
                "time": round(time_s, 4),
                "failed": failed,
                "skipped": skipped,
                "message": message[:500] if message else "",
            }
        )

    totals = {
        "tests": len(cases),
        "failures": sum(1 for c in cases if c["failed"]),
        "errors": 0,
        "skipped": sum(1 for c in cases if c["skipped"]),
        "time": round(sum(c["time"] for c in cases), 4),
    }

    by_class: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for c in cases:
        by_class[c["classname"]].append(c)

    modules: list[dict[str, Any]] = []
    for classname in sorted(by_class.keys()):
        rows = by_class[classname]
        modules.append(
            {
                "classname": classname,
                "test_count": len(rows),
                "failed_count": sum(1 for r in rows if r["failed"]),
                "skipped_count": sum(1 for r in rows if r["skipped"]),
                "time": round(sum(r["time"] for r in rows), 4),
                "tests": rows,
            }
        )

    return {
        "source": str(path),
        "totals": totals,
        "distinct_modules": len(modules),
        "total_test_cases": len(cases),
        "modules": modules,
    }
