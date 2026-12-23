"""Database connection with SQLAlchemy.

The app must start even when the database is missing or down, so the engine
is created lazily and every failure is turned into a simple status.
"""

from collections.abc import Iterator
from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, Session

from app.config import get_database_url

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}

_engine: Engine | None = None
_tables_ready = False


class Base(DeclarativeBase):
    """Parent class for all tables (see app/models.py)."""


def utcnow() -> datetime:
    """Current UTC time without timezone info, the same in PostgreSQL and SQLite."""
    return datetime.now(UTC).replace(tzinfo=None)


def normalize_database_url(raw_url: str) -> str:
    """Make a Neon URL work with SQLAlchemy and the psycopg (v3) driver.

    Neon gives "postgresql://..." (sometimes "postgres://..."). SQLAlchemy
    would pick the psycopg2 driver for that, so we switch it to
    "postgresql+psycopg://". If no sslmode is given and the host is not
    local, we add sslmode=require, because Neon only accepts SSL.
    """
    url = make_url(raw_url)

    if url.drivername in ("postgres", "postgresql", "postgresql+psycopg2"):
        url = url.set(drivername="postgresql+psycopg")

    if "sslmode" not in url.query and url.host not in LOCAL_HOSTS:
        url = url.update_query_dict({"sslmode": "require"})

    return url.render_as_string(hide_password=False)


def get_engine() -> Engine | None:
    """Return the shared engine, or None if DATABASE_URL is not set."""
    global _engine
    if _engine is None:
        raw_url = get_database_url()
        if raw_url is None:
            return None
        _engine = create_engine(
            normalize_database_url(raw_url),
            pool_pre_ping=True,  # Neon closes idle connections; reconnect quietly
            connect_args={"connect_timeout": 5},
        )
    return _engine


def create_tables(engine: Engine) -> None:
    """Create any missing tables. Existing tables and data are kept."""
    import app.models  # noqa: F401  (registers the tables on Base)

    Base.metadata.create_all(engine)


def get_db() -> Iterator[Session]:
    """FastAPI dependency: one database session per request."""
    global _tables_ready
    engine = get_engine()
    if engine is None:
        raise HTTPException(status_code=503, detail="Database not connected")
    if not _tables_ready:
        create_tables(engine)
        _tables_ready = True
    with Session(engine) as db:
        yield db


def check_database() -> str:
    """Return "connected", "not_configured" or "not_connected"."""
    try:
        engine = get_engine()
        if engine is None:
            return "not_configured"
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return "connected"
    except Exception:
        # Do not log the error: it can contain the connection string.
        return "not_connected"
