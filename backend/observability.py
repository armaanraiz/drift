from __future__ import annotations

import json
import logging
import os
from datetime import UTC, datetime
from typing import Any

_LOGGER = logging.getLogger("drift.observability")
_LOGGING_CONFIGURED = False


def configure_logging() -> None:
    global _LOGGING_CONFIGURED
    if _LOGGING_CONFIGURED:
        return

    logging.basicConfig(
        level=getattr(logging, os.getenv("LOG_LEVEL", "INFO").upper(), logging.INFO)
    )
    _LOGGING_CONFIGURED = True


def environment_name() -> str:
    return os.getenv("ENVIRONMENT", "dev")


def _json_default(value: Any) -> str:
    if isinstance(value, datetime):
        return value.isoformat()
    return str(value)


def log_event(event: str, level: int = logging.INFO, **fields: Any) -> None:
    configure_logging()
    payload = {
        "timestamp": datetime.now(UTC).isoformat(),
        "environment": environment_name(),
        "event": event,
        **fields,
    }
    _LOGGER.log(level, json.dumps(payload, default=_json_default, sort_keys=True))


def emit_metric(
    metric_name: str,
    value: float,
    *,
    unit: str = "Count",
    namespace: str = "DRIFT/Application",
    dimensions: dict[str, str] | None = None,
    properties: dict[str, Any] | None = None,
) -> None:
    configure_logging()
    dimensions = dimensions or {}
    properties = properties or {}
    dimension_names = list(dimensions.keys())

    payload: dict[str, Any] = {
        "_aws": {
            "Timestamp": int(datetime.now(UTC).timestamp() * 1000),
            "CloudWatchMetrics": [
                {
                    "Namespace": namespace,
                    "Dimensions": [dimension_names],
                    "Metrics": [{"Name": metric_name, "Unit": unit}],
                }
            ],
        },
        metric_name: value,
        **dimensions,
        **properties,
    }
    _LOGGER.info(json.dumps(payload, default=_json_default, sort_keys=True))


def emit_application_metric(
    metric_name: str,
    value: float = 1,
    *,
    unit: str = "Count",
    service: str,
    operation: str,
    properties: dict[str, Any] | None = None,
) -> None:
    emit_metric(
        metric_name,
        value,
        unit=unit,
        namespace="DRIFT/Application",
        dimensions={
            "Environment": environment_name(),
            "Service": service,
            "Operation": operation,
        },
        properties=properties,
    )
