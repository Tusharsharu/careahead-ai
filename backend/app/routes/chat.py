"""One symptom check, in the order the safety rules require.

1. Red-flag rules on the raw message, before any AI call.
2. Red flag: skip the AI and return the fixed emergency response.
3. No answers to the warning-sign questions yet: ask them.
4. Otherwise ask Claude (structured output), validate it, and run the rules
   again on the symptoms it extracted.
5. The rules set the final level. The AI can never lower it.
"""

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import ai, demo_ai
from app.consent import user_with_consent
from app.db import get_db
from app.db import utcnow
from app.models import CheckIn, FollowUp, User
from app.routes.environment import current_conditions
from app.safety.air import poor_air_with_breathing_symptom
from app.safety.assess import RED, assess, check_message
from app.safety.follow_up import FOLLOW_UP_AFTER, needs_follow_up
from app.safety.questions import WARNING_QUESTIONS
from app.safety.red_flags import EMERGENCY_RESPONSE

router = APIRouter(prefix="/chat", tags=["chat"])

# What to do next, written by us (not by the AI). Not yet clinically reviewed.
NEXT_STEPS = {
    "green": (
        "This looks like a low-concern pattern. Rest, drink water and keep an eye on how you feel. "
        "Check in again if it gets worse or something new appears."
    ),
    "yellow": (
        "Please talk to a doctor soon about this. If it gets worse, or you notice any warning "
        "sign such as chest pain or trouble breathing, call 112."
    ),
}

AI_UNAVAILABLE_REPLY = (
    "I couldn't get an AI answer right now, so I'm playing it safe. "
    "The next step below is based on our safety rules."
)

Answer = Literal["yes", "no", "not_sure"]


class CheckRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    answers: dict[str, Answer] | None = None


class Question(BaseModel):
    id: str
    text: str


class CheckResult(BaseModel):
    check_in_id: int
    level: Literal["green", "yellow", "red"]
    reply: str | None  # the AI's words; None when the AI was skipped
    next_step: str  # our fixed text
    symptoms: list[str]
    ai_used: bool  # True only when the real Claude reply was used
    reply_source: Literal["claude", "demo"] | None  # shown as a label in the app
    follow_up_due_at: datetime | None = None  # set for yellow: we ask again later


class CheckResponse(BaseModel):
    status: Literal["questions", "result"]
    questions: list[Question] = []
    result: CheckResult | None = None


def _profile_for_ai(user: User) -> dict:
    """Only what helps the AI. Never the name or email."""
    return {
        "age": user.profile.age if user.profile else None,
        "conditions": [c.name for c in user.conditions],
        "allergies": [a.name for a in user.allergies],
        "medicines_taken": [m.name for m in user.medications],
    }


def _add_follow_up(db: Session, user: User, check_in: CheckIn) -> datetime:
    """A newer follow-up replaces any older one the user has not answered yet."""
    now = utcnow()
    for old in user.follow_ups:
        if old.answer is None:
            old.answer, old.answered_at = "replaced", now
    follow_up = FollowUp(user_id=user.id, check_in_id=check_in.id, due_at=now + FOLLOW_UP_AFTER)
    db.add(follow_up)
    db.commit()
    return follow_up.due_at


def _save(db: Session, user: User, **fields) -> CheckIn:
    check_in = CheckIn(user_id=user.id, **fields)
    db.add(check_in)
    db.commit()
    db.refresh(check_in)
    return check_in


@router.post("/check", response_model=CheckResponse)
def run_check(
    body: CheckRequest, user: User = Depends(user_with_consent), db: Session = Depends(get_db)
) -> CheckResponse:
    message = body.message.strip()

    # Steps 1 and 2: red flag in the raw message -> no AI at all.
    early = check_message(message)
    if early is not None:
        saved = _save(db, user, message=message, answers=body.answers or {}, symptoms=[],
                      level=RED, reasons=early.reasons, reply=None, ai_used=False)
        return CheckResponse(status="result", result=CheckResult(
            check_in_id=saved.id, level=RED, reply=None,
            next_step=early.emergency_response, symptoms=[], ai_used=False, reply_source=None,
        ))

    # Step 3: always ask the fixed warning-sign questions.
    if body.answers is None:
        return CheckResponse(
            status="questions",
            questions=[Question(id=q.id, text=q.text) for q in WARNING_QUESTIONS],
        )

    # Step 4: the AI (any failure gives None). Without an API key, the demo AI.
    answers = dict(body.answers)
    profile = _profile_for_ai(user)
    if ai.claude_available():
        claude = ai.ask_claude(message, answers, profile)
        source = "claude" if claude else None
    else:
        claude = demo_ai.demo_check(message, answers, profile)
        source = "demo"

    # Step 5: the rules decide. Poor air only counts with location consent.
    symptoms = claude.symptoms if claude else []
    current = current_conditions(db, user)
    aqi = current.air.us_aqi if current and current.air else None
    result = assess(
        message,
        answers=answers,
        extracted_symptoms=claude.symptoms if claude else None,
        llm_level=claude.suggested_level if claude else None,
        poor_air_breathing=poor_air_with_breathing_symptom(
            aqi, profile["conditions"], [message, *symptoms]
        ),
    )
    if result.level == RED:
        reply, shown_source = None, None  # on red, show only the fixed emergency text
        # Red can also come from the AI's own suggestion, with no rule matched.
        next_step = result.emergency_response or EMERGENCY_RESPONSE
    else:
        reply = claude.reply if claude else AI_UNAVAILABLE_REPLY
        shown_source = source
        next_step = NEXT_STEPS[result.level]

    saved = _save(db, user, message=message, answers=answers, symptoms=symptoms,
                  level=result.level, reasons=result.reasons,
                  reply=claude.reply if claude else None, ai_used=source == "claude")
    due_at = _add_follow_up(db, user, saved) if needs_follow_up(result.level) else None
    return CheckResponse(status="result", result=CheckResult(
        check_in_id=saved.id, level=result.level, reply=reply, next_step=next_step,
        symptoms=symptoms, ai_used=source == "claude", reply_source=shown_source,
        follow_up_due_at=due_at,
    ))


class LastCheck(BaseModel):
    level: Literal["green", "yellow", "red"]
    created_at: datetime


@router.get("/last", response_model=LastCheck | None)
def last_check(user: User = Depends(user_with_consent), db: Session = Depends(get_db)) -> LastCheck | None:
    """The latest check's level and time, for the home screen. No message text."""
    latest = db.scalar(
        select(CheckIn).where(CheckIn.user_id == user.id).order_by(CheckIn.id.desc()).limit(1)
    )
    return LastCheck(level=latest.level, created_at=latest.created_at) if latest else None
