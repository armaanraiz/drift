from dataclasses import dataclass
from functools import lru_cache
import json
import os
from urllib.parse import quote_plus

import boto3
from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class DatabaseSettings:
    database_url: str | None

    @property
    def enabled(self) -> bool:
        return bool(self.database_url)


def _build_database_url() -> str | None:
    if direct_url := os.getenv("DATABASE_URL"):
        return direct_url

    secret_payload = {}
    if secret_arn := os.getenv("DB_SECRET_ARN"):
        secret_payload = _load_secret_payload(secret_arn)

    host = os.getenv("POSTGRES_HOST") or secret_payload.get("host")
    db_name = os.getenv("POSTGRES_DB") or secret_payload.get("dbname")
    user = os.getenv("POSTGRES_USER") or secret_payload.get("username")
    password = os.getenv("POSTGRES_PASSWORD") or secret_payload.get("password")
    port = os.getenv("POSTGRES_PORT") or str(secret_payload.get("port", "5432"))

    if not all([host, db_name, user, password]):
        return None

    return (
        "postgresql+psycopg://"
        f"{quote_plus(user)}:{quote_plus(password)}@{host}:{port}/{db_name}"
    )


@lru_cache(maxsize=1)
def get_database_settings() -> DatabaseSettings:
    return DatabaseSettings(database_url=_build_database_url())


def clear_database_settings_cache() -> None:
    get_database_settings.cache_clear()


def _load_secret_payload(secret_arn: str) -> dict[str, str]:
    region_name = os.getenv("AWS_REGION")
    client = boto3.client("secretsmanager", region_name=region_name)
    response = client.get_secret_value(SecretId=secret_arn)
    secret_string = response.get("SecretString")
    if not secret_string:
        return {}
    return json.loads(secret_string)
