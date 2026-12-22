"""Database connection with SQLAlchemy.

The app must start even when the database is missing or down, so the engine
is created lazily and every failure is turned into a simple status.
"""

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.engine import make_url

from app.config import get_database_url

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}

_engine: Engine | None = None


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
