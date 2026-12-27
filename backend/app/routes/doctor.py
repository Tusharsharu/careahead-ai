"""Doctor review (Demo). There is no real doctor.

The user asks for a review of a yellow check-in. In the "Doctor view (Demo)"
screen, a fictional doctor approves or declines it with a fixed note.
Red check-ins are never sent for review: they get the emergency response.
"""

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.consent import user_with_consent
from app.db import get_db, utcnow
from app.models import DoctorReview, User
from app.routes.check_ins import own_check_in
from app.safety.red_flags import EMERGENCY_RESPONSE

router = APIRouter(prefix="/doctor", tags=["doctor"])

DOCTOR_NAME = "Dr. Demo (fictional)"
NOTES = {
    "approved": (
        f"{DOCTOR_NAME}: I have looked at your summary. For this demo, a refill of the medicines "
        "already in your profile is approved. If you do not feel better, please see a doctor in "
        "person. If you notice any warning sign, call 112."
    ),
    "declined": (
        f"{DOCTOR_NAME}: Please see a doctor in person before ordering any medicines. "
        "If you notice any warning sign, call 112."
    ),
}


class ReviewIn(BaseModel):
    check_in_id: int


class DecisionIn(BaseModel):
    decision: Literal["approved", "declined"]


class ReviewOut(BaseModel):
    id: int
    check_in_id: int
    status: Literal["pending", "approved", "declined"]
    note: str | None
    summary: dict
    created_at: datetime
    decided_at: datetime | None
    order_placed: bool
    demo: bool = True


def review_out(review: DoctorReview, user: User) -> ReviewOut:
    ordered = any(o.review_id == review.id for o in user.medicine_orders)
    return ReviewOut(
        id=review.id, check_in_id=review.check_in_id, status=review.status, note=review.note,
        summary=review.summary, created_at=review.created_at, decided_at=review.decided_at,
        order_placed=ordered,
    )


@router.post("/reviews", response_model=ReviewOut)
def ask_for_review(
    body: ReviewIn, user: User = Depends(user_with_consent), db: Session = Depends(get_db)
) -> ReviewOut:
    check_in = own_check_in(db, user, body.check_in_id)
    if check_in.level == "red":
        raise HTTPException(status_code=400, detail=EMERGENCY_RESPONSE)
    if check_in.level != "yellow":
        raise HTTPException(status_code=400, detail="A doctor review is offered for yellow results")

    existing = next((r for r in user.doctor_reviews if r.check_in_id == check_in.id), None)
    if existing:
        return review_out(existing, user)

    review = DoctorReview(
        user_id=user.id,
        check_in_id=check_in.id,
        # What the demo doctor sees. Symptoms only, not the user's own words.
        summary={
            "level": check_in.level,
            "symptoms": check_in.symptoms or [],
            "checked_at": check_in.created_at.isoformat(),
            "age": user.profile.age if user.profile else None,
            "conditions": [c.name for c in user.conditions],
            "allergies": [a.name for a in user.allergies],
            "medicines": [m.name for m in user.medications],
        },
    )
    db.add(review)
    db.commit()
    db.refresh(user)
    return review_out(review, user)


@router.get("/reviews", response_model=list[ReviewOut])
def my_reviews(user: User = Depends(user_with_consent)) -> list[ReviewOut]:
    return [review_out(r, user) for r in reversed(user.doctor_reviews)]


@router.post("/reviews/{review_id}/decide", response_model=ReviewOut)
def decide(
    review_id: int, body: DecisionIn,
    user: User = Depends(user_with_consent), db: Session = Depends(get_db),
) -> ReviewOut:
    """Doctor view (Demo): the fictional doctor approves or declines."""
    review = db.get(DoctorReview, review_id)
    if review is None or review.user_id != user.id:
        raise HTTPException(status_code=404, detail="Review not found")
    if review.status != "pending":
        raise HTTPException(status_code=409, detail="This review was already decided")
    review.status, review.note, review.decided_at = body.decision, NOTES[body.decision], utcnow()
    db.commit()
    return review_out(review, user)
