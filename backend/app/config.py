"""Reads settings from backend/.env. Never log these values."""

import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")


def _setting(name: str) -> str | None:
    """Return a setting, or None if it is missing or empty."""
    value = os.getenv(name, "").strip().strip('"').strip("'")
    return value or None


def get_database_url() -> str | None:
    return _setting("DATABASE_URL")


def get_anthropic_api_key() -> str | None:
    return _setting("ANTHROPIC_API_KEY")


def get_openweather_api_key() -> str | None:
    return _setting("OPENWEATHER_API_KEY")
