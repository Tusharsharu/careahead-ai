"""Consent rules.

The user must agree to the current consent version before we store any
health data. If we change the consent text, bump CONSENT_VERSION and
everyone is asked again.
"""

from fastapi import Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import current_user
from app.db import get_db
from app.models import Consent, User

CONSENT_VERSION = "2026-12-v1"
CONSENT_TYPES = ("health_data", "location")


def consent_status(db: Session, user: User) -> dict[str, bool]:
    """For each consent type: is the latest answer "yes" for the current version?"""
    status = {}
    for consent_type in CONSENT_TYPES:
        latest = db.scalar(
            select(Consent)
            .where(Consent.user_id == user.id, Consent.consent_type == consent_type)
            .order_by(Consent.id.desc())
            .limit(1)
        )
        status[consent_type] = bool(
            latest and latest.granted and latest.version == CONSENT_VERSION
        )
    return status


def user_with_consent(
    user: User = Depends(current_user), db: Session = Depends(get_db)
) -> User:
    """FastAPI dependency: a signed-in user who has agreed to health-data use."""
    if not consent_status(db, user)["health_data"]:
        raise HTTPException(status_code=403, detail="Please review and accept the consent first")
    return user
