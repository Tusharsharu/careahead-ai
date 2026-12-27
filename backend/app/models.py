"""Database tables.

Every health table belongs to one user. Deleting a user deletes all of
their data (cascade), which is how "Delete all my data" works.
"""

from datetime import date, datetime

from sqlalchemy import JSON, Boolean, Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base, utcnow

ALL_DATA = "all, delete-orphan"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(60))
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    # Empty for demo users: they sign in with the demo button, not a password.
    password_hash: Mapped[str | None] = mapped_column(String(300))
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    sessions: Mapped[list["AuthSession"]] = relationship(
        back_populates="user", cascade=ALL_DATA, passive_deletes=True
    )
    consents: Mapped[list["Consent"]] = relationship(cascade=ALL_DATA, passive_deletes=True)
    profile: Mapped["UserProfile | None"] = relationship(cascade=ALL_DATA, passive_deletes=True)
    allergies: Mapped[list["Allergy"]] = relationship(
        cascade=ALL_DATA, passive_deletes=True, order_by="Allergy.id"
    )
    conditions: Mapped[list["MedicalCondition"]] = relationship(
        cascade=ALL_DATA, passive_deletes=True, order_by="MedicalCondition.id"
    )
    medications: Mapped[list["Medication"]] = relationship(
        cascade=ALL_DATA, passive_deletes=True, order_by="Medication.id"
    )
    check_ins: Mapped[list["CheckIn"]] = relationship(
        cascade=ALL_DATA, passive_deletes=True, order_by="CheckIn.id"
    )
    location: Mapped["UserLocation | None"] = relationship(cascade=ALL_DATA, passive_deletes=True)
    band_readings: Mapped[list["BandReading"]] = relationship(
        cascade=ALL_DATA, passive_deletes=True, order_by="BandReading.day"
    )
    follow_ups: Mapped[list["FollowUp"]] = relationship(cascade=ALL_DATA, passive_deletes=True)
    doctor_reviews: Mapped[list["DoctorReview"]] = relationship(
        cascade=ALL_DATA, passive_deletes=True, order_by="DoctorReview.id"
    )
    medicine_orders: Mapped[list["MedicineOrder"]] = relationship(
        cascade=ALL_DATA, passive_deletes=True, order_by="MedicineOrder.id"
    )


def _user_fk() -> Mapped[int]:
    return mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)


class AuthSession(Base):
    """A signed-in browser. We store only a hash of the cookie token."""

    __tablename__ = "sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = _user_fk()
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime)

    user: Mapped[User] = relationship(back_populates="sessions")


class Consent(Base):
    """One row each time the user gives or changes a consent."""

    __tablename__ = "consents"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = _user_fk()
    consent_type: Mapped[str] = mapped_column(String(30))  # "health_data" or "location"
    version: Mapped[str] = mapped_column(String(20))
    granted: Mapped[bool] = mapped_column(Boolean)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class UserProfile(Base):
    __tablename__ = "user_profiles"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    age: Mapped[int | None] = mapped_column(Integer)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)


class Allergy(Base):
    """Allergies and earlier bad reactions to a medicine, as the user reports them."""

    __tablename__ = "allergies"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = _user_fk()
    name: Mapped[str] = mapped_column(String(100))
    reaction: Mapped[str | None] = mapped_column(String(200))


class MedicalCondition(Base):
    __tablename__ = "medical_conditions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = _user_fk()
    name: Mapped[str] = mapped_column(String(100))


class Medication(Base):
    """Medicines the user says they currently take. We never suggest medicines."""

    __tablename__ = "medications"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = _user_fk()
    name: Mapped[str] = mapped_column(String(100))
    dose: Mapped[str | None] = mapped_column(String(100))


class CheckIn(Base):
    """One symptom check: what the user wrote and the level the rules gave."""

    __tablename__ = "check_ins"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = _user_fk()
    message: Mapped[str] = mapped_column(Text)
    answers: Mapped[dict] = mapped_column(JSON, default=dict)  # warning-sign question answers
    symptoms: Mapped[list] = mapped_column(JSON, default=list)  # extracted by the AI
    level: Mapped[str] = mapped_column(String(10))  # "green", "yellow" or "red"
    reasons: Mapped[list] = mapped_column(JSON, default=list)  # rule ids only
    reply: Mapped[str | None] = mapped_column(Text)  # the AI's reply, if it was used
    ai_used: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class UserLocation(Base):
    """The city the user picked for weather and air quality. Saved only with location consent."""

    __tablename__ = "user_locations"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    city: Mapped[str] = mapped_column(String(40))  # a key from app/environment.py CITIES


class BandReading(Base):
    """One day of fitness band data. Demo data only: there is no real band."""

    __tablename__ = "band_readings"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = _user_fk()
    day: Mapped[date] = mapped_column(Date)
    resting_hr: Mapped[int] = mapped_column(Integer)  # beats per minute
    sleep_minutes: Mapped[int] = mapped_column(Integer)
    steps: Mapped[int] = mapped_column(Integer)


def _check_in_fk() -> Mapped[int]:
    return mapped_column(ForeignKey("check_ins.id", ondelete="CASCADE"), index=True)


class FollowUp(Base):
    """Asks "How are you feeling now?" some time after a yellow check."""

    __tablename__ = "follow_ups"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = _user_fk()
    check_in_id: Mapped[int] = _check_in_fk()
    due_at: Mapped[datetime] = mapped_column(DateTime)
    # None until answered: "better", "same", "worse", or "replaced" by a newer follow-up.
    answer: Mapped[str | None] = mapped_column(String(10))
    answered_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class DoctorReview(Base):
    """Demo only: a fictional doctor looks at a check-in summary. No real doctor."""

    __tablename__ = "doctor_reviews"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = _user_fk()
    check_in_id: Mapped[int] = _check_in_fk()
    summary: Mapped[dict] = mapped_column(JSON)  # what the doctor sees
    status: Mapped[str] = mapped_column(String(10), default="pending")  # pending, approved, declined
    note: Mapped[str | None] = mapped_column(Text)  # fixed text, see routes/doctor.py
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime)


class MedicineOrder(Base):
    """Demo only: a refill of medicines already in the profile. Nothing is really ordered."""

    __tablename__ = "medicine_orders"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = _user_fk()
    review_id: Mapped[int] = mapped_column(
        ForeignKey("doctor_reviews.id", ondelete="CASCADE"), unique=True  # one order per approval
    )
    items: Mapped[list] = mapped_column(JSON)  # [{"name": ..., "dose": ...}]
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
