from contextlib import contextmanager

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import NullPool

from .config import clear_database_settings_cache, get_database_settings

_engine: Engine | None = None
_session_factory: sessionmaker[Session] | None = None


def _build_engine() -> Engine | None:
    settings = get_database_settings()
    if not settings.enabled or settings.database_url is None:
        return None

    connect_args: dict[str, object] = {}
    if settings.database_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False

    return create_engine(
        settings.database_url,
        future=True,
        pool_pre_ping=True,
        poolclass=NullPool,
        connect_args=connect_args,
    )


def get_engine() -> Engine | None:
    global _engine
    if _engine is None:
        _engine = _build_engine()
    return _engine


def database_enabled() -> bool:
    return get_engine() is not None


def get_session_factory() -> sessionmaker[Session]:
    global _session_factory
    engine = get_engine()
    if engine is None:
        raise RuntimeError("Database is not configured.")

    if _session_factory is None:
        _session_factory = sessionmaker(
            bind=engine,
            autoflush=False,
            autocommit=False,
            expire_on_commit=False,
        )
    return _session_factory


@contextmanager
def session_scope() -> Session:
    session = get_session_factory()()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def reset_database_state() -> None:
    global _engine, _session_factory
    if _engine is not None:
        _engine.dispose()
    _engine = None
    _session_factory = None
    clear_database_settings_cache()
