from __future__ import annotations

import os

DEFAULT_SMOKE_URL = "https://mezrprxisl.execute-api.ap-southeast-2.amazonaws.com/prod"


def normalize_base_url(url: str) -> str:
    trimmed = url.strip().rstrip("/")
    if trimmed.endswith("/health"):
        return trimmed[: -len("/health")]
    return trimmed


def get_default_base_url() -> str:
    return normalize_base_url(os.getenv("TESTING_SERVICE_BASE_URL", DEFAULT_SMOKE_URL))
