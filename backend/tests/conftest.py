"""Test setup: each test gets a fresh in-memory SQLite database.

The real Neon database is never touched by these tests.
"""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db import Base, create_tables, get_db
from app.main import app


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    """Tests never call Open-Meteo. A test can set its own fake weather."""
    from app import environment

    monkeypatch.setattr(environment, "fetch_conditions", lambda city: None)
    environment._cache.clear()


@pytest.fixture(autouse=True)
def fresh_login_limit():
    """Wrong-password counts from one test must not block the next."""
    from app import login_limit

    login_limit.reset_all()


@pytest.fixture
def client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,  # one shared in-memory database for the test
    )

    # SQLite only honours ON DELETE CASCADE when foreign keys are switched on.
    @event.listens_for(engine, "connect")
    def _foreign_keys_on(dbapi_connection, _record):
        dbapi_connection.execute("PRAGMA foreign_keys=ON")

    create_tables(engine)

    def test_db():
        with Session(engine) as db:
            yield db

    app.dependency_overrides[get_db] = test_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)
    engine.dispose()


def sign_up(client, email="test.user@example.com", password="correct-horse-1", name="Test User"):
    return client.post("/auth/signup", json={"name": name, "email": email, "password": password})


def accept_consent(client, location=False):
    return client.post("/consent", json={"health_data": True, "location": location})
