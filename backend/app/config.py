"""Reads settings from backend/.env. Never log these values."""

import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")


def get_database_url() -> str | None:
    """Return DATABASE_URL, or None if it is missing or empty."""
    value = os.getenv("DATABASE_URL", "").strip().strip('"').strip("'")
    return value or None
