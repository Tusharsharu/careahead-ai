"""Passwords, sign-in sessions and the "who is signed in" check.

- Passwords are hashed with scrypt (built into Python), never stored as text.
- A session is a random token in an httpOnly cookie. The database keeps only
  its SHA-256 hash, so a leaked database cannot be used to sign in.
"""

import hashlib
import hmac
import os
import secrets
from datetime import timedelta

from fastapi import Cookie, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db, utcnow
from app.models import AuthSession, User

COOKIE_NAME = "careahead_session"
SESSION_DAYS = 7
# Set COOKIE_SECURE=true when the app is served over HTTPS (after deployment).
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"

# scrypt settings: about 16 MB of memory per hash, slow enough to resist guessing.
_SCRYPT = {"n": 2**14, "r": 8, "p": 1, "dklen": 64}


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, **_SCRYPT)
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt_hex, digest_hex = stored.split("$")
    except ValueError:
        return False
    digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt_hex), **_SCRYPT)
    return hmac.compare_digest(digest.hex(), digest_hex)


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def start_session(db: Session, user: User, response: Response) -> None:
    """Sign the user in: save a new session and set the cookie."""
    token = secrets.token_urlsafe(32)
    db.add(
        AuthSession(
            user_id=user.id,
            token_hash=_hash_token(token),
            expires_at=utcnow() + timedelta(days=SESSION_DAYS),
        )
    )
    db.commit()
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=SESSION_DAYS * 24 * 3600,
        httponly=True,  # JavaScript cannot read it
        samesite="lax",
        secure=COOKIE_SECURE,
        path="/",
    )


def end_session(db: Session, token: str | None, response: Response) -> None:
    if token:
        session = db.scalar(select(AuthSession).where(AuthSession.token_hash == _hash_token(token)))
        if session:
            db.delete(session)
            db.commit()
    response.delete_cookie(COOKIE_NAME, path="/")


def current_user(
    db: Session = Depends(get_db),
    careahead_session: str | None = Cookie(default=None),
) -> User:
    """FastAPI dependency: the signed-in user, or 401."""
    if careahead_session:
        session = db.scalar(
            select(AuthSession).where(
                AuthSession.token_hash == _hash_token(careahead_session),
                AuthSession.expires_at > utcnow(),
            )
        )
        if session:
            return session.user
    raise HTTPException(status_code=401, detail="Please sign in")
