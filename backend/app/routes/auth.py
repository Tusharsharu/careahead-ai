"""Sign up, sign in (email or demo user), sign out, and "who am I"."""

from typing import Literal

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import login_limit
from app.auth import COOKIE_NAME, current_user, end_session, hash_password, start_session, verify_password
from app.consent import consent_status
from app.db import get_db
from app.models import User
from app.seed import DEMO_USERS, get_or_create_demo_user

router = APIRouter(prefix="/auth", tags=["auth"])


def _clean_email(value: str) -> str:
    value = value.strip().lower()
    local, _, domain = value.partition("@")
    if not local or "." not in domain or " " in value:
        raise ValueError("Enter a valid email address")
    return value


class SignUpIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    email: str = Field(max_length=254)
    password: str = Field(min_length=8, max_length=128)

    _email = field_validator("email")(_clean_email)

    @field_validator("name")
    @classmethod
    def _strip_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Enter your name")
        return value


class SignInIn(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=128)

    _email = field_validator("email")(_clean_email)


class DemoSignInIn(BaseModel):
    demo_user: Literal["aman", "priya", "rahul", "sunita"]


class MeOut(BaseModel):
    id: int
    name: str
    email: str | None  # hidden for demo users
    is_demo: bool
    needs_consent: bool
    location_consent: bool


def me_out(db: Session, user: User) -> MeOut:
    status = consent_status(db, user)
    return MeOut(
        id=user.id,
        name=user.name,
        email=None if user.is_demo else user.email,
        is_demo=user.is_demo,
        needs_consent=not status["health_data"],
        location_consent=status["location"],
    )


@router.post("/signup", response_model=MeOut, status_code=201)
def sign_up(body: SignUpIn, response: Response, db: Session = Depends(get_db)) -> MeOut:
    if db.scalar(select(User).where(User.email == body.email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(name=body.name, email=body.email, password_hash=hash_password(body.password))
    db.add(user)
    db.commit()
    start_session(db, user, response)
    return me_out(db, user)


@router.post("/login", response_model=MeOut)
def sign_in(body: SignInIn, response: Response, db: Session = Depends(get_db)) -> MeOut:
    if login_limit.is_blocked(body.email):
        raise HTTPException(
            status_code=429,
            detail="Too many wrong passwords. Please wait 15 minutes and try again.",
        )
    user = db.scalar(select(User).where(User.email == body.email))
    # Same message whether the email or the password is wrong.
    if not user or not user.password_hash or not verify_password(body.password, user.password_hash):
        login_limit.record_failure(body.email)
        raise HTTPException(status_code=401, detail="Email or password is incorrect")
    login_limit.clear(body.email)
    start_session(db, user, response)
    return me_out(db, user)


@router.post("/demo-login", response_model=MeOut)
def demo_sign_in(body: DemoSignInIn, response: Response, db: Session = Depends(get_db)) -> MeOut:
    user = get_or_create_demo_user(db, body.demo_user)
    start_session(db, user, response)
    return me_out(db, user)


@router.get("/demo-users")
def demo_users() -> list[dict]:
    """Names shown on the Welcome screen."""
    return [{"key": key, "name": data["name"]} for key, data in DEMO_USERS.items()]


@router.post("/logout", status_code=204)
def sign_out(
    response: Response,
    db: Session = Depends(get_db),
    careahead_session: str | None = Cookie(default=None, alias=COOKIE_NAME),
) -> None:
    end_session(db, careahead_session, response)


@router.get("/me", response_model=MeOut)
def who_am_i(user: User = Depends(current_user), db: Session = Depends(get_db)) -> MeOut:
    return me_out(db, user)
