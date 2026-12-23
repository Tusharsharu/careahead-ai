"""The user's health profile: read it, replace it, or delete everything.

The profile is saved as one whole form (PUT), which keeps the code simple:
the lists sent by the app replace the lists in the database.
"""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.consent import user_with_consent
from app.auth import current_user
from app.db import get_db
from app.models import Allergy, MedicalCondition, Medication, User, UserProfile

router = APIRouter(tags=["profile"])

MAX_ITEMS = 30


def _strip(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value or None


class AllergyIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    reaction: str | None = Field(default=None, max_length=200)

    _clean = field_validator("name", "reaction")(_strip)


class ConditionIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)

    _clean = field_validator("name")(_strip)


class MedicationIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    dose: str | None = Field(default=None, max_length=100)

    _clean = field_validator("name", "dose")(_strip)


class ProfileData(BaseModel):
    age: int | None = Field(default=None, ge=1, le=120)
    allergies: list[AllergyIn] = Field(default=[], max_length=MAX_ITEMS)
    conditions: list[ConditionIn] = Field(default=[], max_length=MAX_ITEMS)
    medications: list[MedicationIn] = Field(default=[], max_length=MAX_ITEMS)


def profile_out(user: User) -> ProfileData:
    return ProfileData(
        age=user.profile.age if user.profile else None,
        allergies=[AllergyIn(name=a.name, reaction=a.reaction) for a in user.allergies],
        conditions=[ConditionIn(name=c.name) for c in user.conditions],
        medications=[MedicationIn(name=m.name, dose=m.dose) for m in user.medications],
    )


@router.get("/profile", response_model=ProfileData)
def get_profile(user: User = Depends(user_with_consent)) -> ProfileData:
    return profile_out(user)


@router.put("/profile", response_model=ProfileData)
def save_profile(
    body: ProfileData, user: User = Depends(user_with_consent), db: Session = Depends(get_db)
) -> ProfileData:
    if user.profile is None:
        user.profile = UserProfile()
    user.profile.age = body.age
    # Empty names are dropped (a blank row the user did not fill in).
    user.allergies = [Allergy(name=a.name, reaction=a.reaction) for a in body.allergies if a.name]
    user.conditions = [MedicalCondition(name=c.name) for c in body.conditions if c.name]
    user.medications = [Medication(name=m.name, dose=m.dose) for m in body.medications if m.name]
    db.commit()
    db.refresh(user)
    return profile_out(user)


@router.delete("/me", status_code=204)
def delete_my_data(user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    """Delete the account and everything linked to it. This cannot be undone."""
    db.delete(user)
    db.commit()
