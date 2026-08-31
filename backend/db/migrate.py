from pathlib import Path

from sqlalchemy import inspect, text
from sqlalchemy.engine import Connection
from sqlalchemy.exc import OperationalError, ProgrammingError

from .models import Base
from .session import get_engine

SQLITE_BOOTSTRAP_MIGRATIONS = {
    "001_create_market_data.sql",
    "002_create_users.sql",
    "003_create_portfolios_and_holdings.sql",
    "003_create_replay_sessions.sql",
    "004_expand_playground_features.sql",
    "005_add_playground_protection_levels.sql",
    "006_add_users_snaptrade_user_secret.sql",
}


def _read_migration_statements(path: Path) -> list[str]:
    content = path.read_text().strip()
    return [statement.strip() for statement in content.split(";") if statement.strip()]


def _execute_migration_statement(connection, statement: str) -> None:
    """Run one SQL statement; allow duplicate-column errors for idempotent ADD COLUMN."""
    try:
        connection.execute(text(statement))
    except (OperationalError, ProgrammingError) as exc:
        # SQLite: duplicate column name. Postgres: column … already exists
        message = str(getattr(exc, "orig", exc) or exc).lower()
        if "add column" in statement.lower() and (
            "duplicate column" in message or "already exists" in message
        ):
            return
        raise


def _migration_table_statement(dialect_name: str) -> str:
    if dialect_name == "sqlite":
        return """
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version VARCHAR(255) PRIMARY KEY,
                applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """
    return """
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version VARCHAR(255) PRIMARY KEY,
            applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    """


def _record_applied_migration(connection: Connection, version: str) -> None:
    connection.execute(
        text("INSERT INTO schema_migrations (version) VALUES (:version)"),
        {"version": version},
    )


def _sqlite_has_table(connection: Connection, table_name: str) -> bool:
    return inspect(connection).has_table(table_name)


def _sqlite_table_columns(connection: Connection, table_name: str) -> set[str]:
    if not _sqlite_has_table(connection, table_name):
        return set()
    rows = connection.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
    return {str(row[1]) for row in rows}


def _ensure_sqlite_column(
    connection: Connection, table_name: str, column_name: str, column_sql: str
) -> None:
    if not _sqlite_has_table(connection, table_name):
        return
    if column_name in _sqlite_table_columns(connection, table_name):
        return
    connection.execute(
        text(f"ALTER TABLE {table_name} ADD COLUMN {column_name} {column_sql}")
    )


def _bootstrap_sqlite_schema(
    connection: Connection, migrations: list[Path], applied_versions: set[str]
) -> list[str]:
    Base.metadata.create_all(bind=connection)

    sqlite_repairs = {
        "users": [
            ("snaptrade_user_secret", "VARCHAR(255)"),
        ],
        "replay_sessions": [
            ("watchlist", "VARCHAR(255) NOT NULL DEFAULT 'AAPL'"),
            ("active_asset", "VARCHAR(16) NOT NULL DEFAULT 'AAPL'"),
            ("replay_speed_ms", "INTEGER NOT NULL DEFAULT 1300"),
            ("fee_bps", "FLOAT NOT NULL DEFAULT 0"),
            ("slippage_bps", "FLOAT NOT NULL DEFAULT 0"),
            ("latency_ticks", "INTEGER NOT NULL DEFAULT 0"),
            ("max_position_notional", "FLOAT NOT NULL DEFAULT 5000"),
            ("max_drawdown_pct", "FLOAT NOT NULL DEFAULT 20"),
            ("max_trades", "INTEGER NOT NULL DEFAULT 25"),
            ("auto_halt_on_risk", "BOOLEAN NOT NULL DEFAULT 1"),
            ("halted_reason", "TEXT"),
            ("xp_points", "INTEGER NOT NULL DEFAULT 0"),
            ("level", "INTEGER NOT NULL DEFAULT 1"),
            ("stop_loss_price", "FLOAT"),
            ("take_profit_price", "FLOAT"),
        ],
        "replay_trades": [
            ("asset", "VARCHAR(16) NOT NULL DEFAULT 'AAPL'"),
            ("order_type", "VARCHAR(16) NOT NULL DEFAULT 'market'"),
            ("fee_paid", "FLOAT NOT NULL DEFAULT 0"),
            ("slippage_paid", "FLOAT NOT NULL DEFAULT 0"),
            ("linked_order_id", "INTEGER"),
            ("trigger_reason", "VARCHAR(24) NOT NULL DEFAULT 'manual'"),
            ("stop_loss_price", "FLOAT"),
            ("take_profit_price", "FLOAT"),
        ],
        "replay_orders": [
            ("stop_loss_price", "FLOAT"),
            ("take_profit_price", "FLOAT"),
        ],
    }

    for table_name, columns in sqlite_repairs.items():
        for column_name, column_sql in columns:
            _ensure_sqlite_column(connection, table_name, column_name, column_sql)

    applied_now: list[str] = []
    for migration in migrations:
        if migration.name not in SQLITE_BOOTSTRAP_MIGRATIONS:
            continue
        if migration.name in applied_versions:
            continue
        _record_applied_migration(connection, migration.name)
        applied_versions.add(migration.name)
        applied_now.append(migration.name)

    return applied_now


def run_migrations() -> list[str]:
    engine = get_engine()
    if engine is None:
        raise RuntimeError(
            "Database is not configured. Set DATABASE_URL or POSTGRES_*."
        )

    migrations_dir = Path(__file__).resolve().parent / "migrations"
    applied_now: list[str] = []

    migrations = sorted(migrations_dir.glob("*.sql"))

    with engine.begin() as connection:
        connection.execute(text(_migration_table_statement(engine.dialect.name)))

        applied_versions = {
            row[0]
            for row in connection.execute(
                text("SELECT version FROM schema_migrations")
            ).fetchall()
        }

        if engine.dialect.name == "sqlite":
            applied_now.extend(
                _bootstrap_sqlite_schema(connection, migrations, applied_versions)
            )

        for migration in migrations:
            if migration.name in applied_versions:
                continue

            for statement in _read_migration_statements(migration):
                _execute_migration_statement(connection, statement)

            _record_applied_migration(connection, migration.name)
            applied_now.append(migration.name)

    return applied_now
