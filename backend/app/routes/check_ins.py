"""Check-in history and follow-ups ("How are you feeling now?")."""

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.consent import user_with_consent
from app.db import get_db, utcnow
from app.models import CheckIn, FollowUp, User
from app.routes.chat import NEXT_STEPS
from app.safety.follow_up import OUTCOMES
from app.safety.questions import WARNING_QUESTIONS
from app.safety.reason_text import emergency_text, explain

router = APIRouter(tags=["check-ins"])

HISTORY_LIMIT = 30


class FollowUpOut(BaseModel):
    id: int
    check_in_id: int
    due_at: datetime
    due: bool  # True: time to ask
    answer: str | None


class CheckInOut(BaseModel):
    id: int
    level: Literal["green", "yellow", "red"]
    symptoms: list[str]
    created_at: datetime
    follow_up: FollowUpOut | None
    review_status: str | None  # demo doctor review, if one was asked for


class QuestionAnswer(BaseModel):
    question: str
    answer: Literal["yes", "no", "not_sure"] | None  # None: not asked (a red flag stopped the check)


class CheckInDetail(CheckInOut):
    message: str  # the user's own words, shown only to that user
    answers: list[QuestionAnswer]
    reply: str | None  # never shown for red
    reply_source: Literal["claude", "demo"] | None
    next_step: str
    why: list[str]  # plain-English reasons for the level


class AnswerIn(BaseModel):
    answer: Literal["better", "same", "worse"]


class AnswerOut(BaseModel):
    message: str
    next: Literal["done", "doctor", "new_check"]
    check_in_id: int


def follow_up_out(f: FollowUp) -> FollowUpOut:
    return FollowUpOut(id=f.id, check_in_id=f.check_in_id, due_at=f.due_at,
                       due=f.answer is None and f.due_at <= utcnow(), answer=f.answer)


def _own_follow_up(db: Session, user: User, follow_up_id: int) -> FollowUp:
    follow_up = db.get(FollowUp, follow_up_id)
    if follow_up is None or follow_up.user_id != user.id:
        raise HTTPException(status_code=404, detail="Follow-up not found")
    return follow_up


@router.get("/check-ins", response_model=list[CheckInOut])
def history(user: User = Depends(user_with_consent), db: Session = Depends(get_db)) -> list[CheckInOut]:
    check_ins = db.scalars(
        select(CheckIn).where(CheckIn.user_id == user.id).order_by(CheckIn.id.desc()).limit(HISTORY_LIMIT)
    ).all()
    follow_ups = {f.check_in_id: f for f in user.follow_ups}
    reviews = {r.check_in_id: r.status for r in user.doctor_reviews}
    return [
        CheckInOut(
            id=c.id, level=c.level, symptoms=c.symptoms or [], created_at=c.created_at,
            follow_up=follow_up_out(follow_ups[c.id]) if c.id in follow_ups else None,
            review_status=reviews.get(c.id),
        )
        for c in check_ins
    ]


@router.get("/check-ins/{check_in_id}", response_model=CheckInDetail)
def check_in_detail(
    check_in_id: int, user: User = Depends(user_with_consent), db: Session = Depends(get_db)
) -> CheckInDetail:
    c = own_check_in(db, user, check_in_id)
    follow_up = next((f for f in user.follow_ups if f.check_in_id == c.id), None)
    review = next((r for r in user.doctor_reviews if r.check_in_id == c.id), None)
    answers = c.answers or {}
    red = c.level == "red"
    return CheckInDetail(
        id=c.id, level=c.level, symptoms=c.symptoms or [], created_at=c.created_at,
        follow_up=follow_up_out(follow_up) if follow_up else None,
        review_status=review.status if review else None,
        message=c.message,
        answers=[QuestionAnswer(question=q.text, answer=answers.get(q.id)) for q in WARNING_QUESTIONS],
        reply=None if red else c.reply,
        reply_source=None if red or not c.reply else ("claude" if c.ai_used else "demo"),
        next_step=emergency_text(c.reasons or []) if red else NEXT_STEPS[c.level],
        why=explain(c.level, c.reasons or []),
    )


@router.get("/follow-ups", response_model=list[FollowUpOut])
def open_follow_ups(user: User = Depends(user_with_consent)) -> list[FollowUpOut]:
    """Follow-ups not answered yet, due or not."""
    return [follow_up_out(f) for f in user.follow_ups if f.answer is None]


@router.post("/follow-ups/{follow_up_id}/answer", response_model=AnswerOut)
def answer_follow_up(
    follow_up_id: int, body: AnswerIn,
    user: User = Depends(user_with_consent), db: Session = Depends(get_db),
) -> AnswerOut:
    follow_up = _own_follow_up(db, user, follow_up_id)
    if follow_up.answer is not None:
        raise HTTPException(status_code=409, detail="This follow-up was already answered")
    if follow_up.due_at > utcnow():
        raise HTTPException(status_code=400, detail="This follow-up is not due yet")
    follow_up.answer, follow_up.answered_at = body.answer, utcnow()
    db.commit()
    outcome = OUTCOMES[body.answer]
    return AnswerOut(message=outcome.message, next=outcome.next, check_in_id=follow_up.check_in_id)


@router.post("/follow-ups/{follow_up_id}/due-now", response_model=FollowUpOut)
def make_due_now(
    follow_up_id: int, user: User = Depends(user_with_consent), db: Session = Depends(get_db)
) -> FollowUpOut:
    """Demo users only: skip the 24-hour wait so the demo can show a follow-up."""
    if not user.is_demo:
        raise HTTPException(status_code=403, detail="Only demo users can skip the wait")
    follow_up = _own_follow_up(db, user, follow_up_id)
    if follow_up.answer is not None:
        raise HTTPException(status_code=409, detail="This follow-up was already answered")
    follow_up.due_at = utcnow()
    db.commit()
    return follow_up_out(follow_up)


# Used by routes/doctor.py.
def own_check_in(db: Session, user: User, check_in_id: int) -> CheckIn:
    check_in = db.get(CheckIn, check_in_id)
    if check_in is None or check_in.user_id != user.id:
        raise HTTPException(status_code=404, detail="Check-in not found")
    return check_in

