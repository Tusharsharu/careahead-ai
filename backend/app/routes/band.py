"""Fitness band (Demo): connect, read the last 14 days and the insight, disconnect.

There is no real band. "Connect" saves 14 days of demo data for the user.
"""

from datetime import date

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.band_demo import demo_days
from app.consent import user_with_consent
from app.db import get_db
from app.models import BandReading, User
from app.safety.band_rules import WHY_SHOWN, Day, analyse
from app.seed import demo_key

router = APIRouter(prefix="/band", tags=["band"])


class Reading(BaseModel):
    day: date
    resting_hr: int
    sleep_minutes: int
    steps: int


class ChangeOut(BaseModel):
    metric: str
    usual: int
    recent: int
    text: str


class Insight(BaseModel):
    enough_data: bool
    check_in: bool  # True: ask the user how they feel
    changes: list[ChangeOut]
    why_shown: str | None


class BandOut(BaseModel):
    connected: bool
    demo: bool = True  # always demo data
    days: list[Reading]
    insight: Insight | None


def band_out(user: User) -> BandOut:
    readings = user.band_readings
    if not readings:
        return BandOut(connected=False, days=[], insight=None)

    result = analyse([Day(r.resting_hr, r.sleep_minutes, r.steps) for r in readings])
    insight = Insight(
        enough_data=result.enough_data,
        check_in=result.check_in,
        changes=[ChangeOut(**vars(c)) for c in result.changes],
        why_shown=WHY_SHOWN if result.check_in else None,
    )
    days = [Reading(day=r.day, resting_hr=r.resting_hr, sleep_minutes=r.sleep_minutes,
                    steps=r.steps) for r in readings]
    return BandOut(connected=True, days=days, insight=insight)


@router.get("", response_model=BandOut)
def get_band(user: User = Depends(user_with_consent)) -> BandOut:
    return band_out(user)


@router.post("/connect", response_model=BandOut)
def connect_band(user: User = Depends(user_with_consent), db: Session = Depends(get_db)) -> BandOut:
    """Load 14 days of demo data. Connecting again replaces the old data."""
    user.band_readings = [BandReading(**d) for d in demo_days(demo_key(user), date.today())]
    db.commit()
    db.refresh(user)
    return band_out(user)


@router.delete("", status_code=204)
def disconnect_band(user: User = Depends(user_with_consent), db: Session = Depends(get_db)) -> None:
    user.band_readings = []
    db.commit()
