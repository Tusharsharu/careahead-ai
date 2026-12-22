import pytest
from fastapi.testclient import TestClient

from app import db
from app.config import get_database_url
from app.main import app

client = TestClient(app)


@pytest.fixture
def fresh_engine():
    """Reset the cached engine before and after a test."""
    db._engine = None
    yield
    db._engine = None


def test_health_without_database_url(monkeypatch, fresh_engine):
    monkeypatch.setenv("DATABASE_URL", "")
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"api": "ok", "database": "not_configured"}


def test_health_when_database_is_down(monkeypatch, fresh_engine):
    # Nothing listens on port 1, so the connection fails fast.
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:pass@127.0.0.1:1/demo")
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"api": "ok", "database": "not_connected"}


def test_neon_url_gets_psycopg_driver_and_keeps_its_options():
    raw = (
        "postgresql://user:secret@ep-demo-123.ap-southeast-1.aws.neon.tech/neondb"
        "?sslmode=require&channel_binding=require"
    )
    url = db.normalize_database_url(raw)
    assert url.startswith("postgresql+psycopg://user:secret@ep-demo-123")
    assert "sslmode=require" in url
    assert "channel_binding=require" in url


def test_remote_url_without_sslmode_gets_ssl():
    url = db.normalize_database_url("postgres://user:secret@db.example.com/app")
    assert url.startswith("postgresql+psycopg://")
    assert "sslmode=require" in url


def test_local_url_is_not_forced_to_ssl():
    url = db.normalize_database_url("postgresql://user:secret@localhost/app")
    assert "sslmode" not in url


@pytest.mark.skipif(get_database_url() is None, reason="DATABASE_URL not set in backend/.env")
def test_real_database_connects(fresh_engine):
    assert client.get("/health").json()["database"] == "connected"
