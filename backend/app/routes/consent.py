"""Save the user's consent choices."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.auth import current_user
from app.consent import CONSENT_VERSION
from app.db import get_db
from app.models import Consent, User

router = APIRouter(tags=["consent"])


class ConsentIn(BaseModel):
    health_data: bool
    location: bool = False


@router.get("/consent/version")
def consent_version() -> dict:
    return {"version": CONSENT_VERSION}


@router.post("/consent", status_code=204)
def give_consent(
    body: ConsentIn, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> None:
    if not body.health_data:
        raise HTTPException(
            status_code=400, detail="CareAhead cannot work without consent to use health data"
        )
    for consent_type, granted in (("health_data", True), ("location", body.location)):
        db.add(
            Consent(
                user_id=user.id,
                consent_type=consent_type,
                version=CONSENT_VERSION,
                granted=granted,
            )
        )
    db.commit()
