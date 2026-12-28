"""Plain-English text for the rule ids saved with each check (CheckIn.reasons).

Shown on the past-check screen so the user can see why a level was chosen.
The ids come from app/safety/assess.py.
"""

from app.safety.questions import WARNING_QUESTIONS
from app.safety.red_flags import EMERGENCY_RESPONSE, RULES

_FLAGS = {rule.id: rule for rule in RULES}
_QUESTIONS = {q.id: q.text for q in WARNING_QUESTIONS}


def reason_text(reason: str) -> str | None:
    kind, _, key = reason.partition(":")
    if kind == "red_flag" and key in _FLAGS:
        return f"Warning sign found in your words: {_FLAGS[key].label.lower()}."
    if kind == "question_yes" and key in _QUESTIONS:
        return f'You answered "yes" to: {_QUESTIONS[key]}'
    if kind == "question_unclear" and key in _QUESTIONS:
        return f'You were not sure, or did not answer: {_QUESTIONS[key]}'
    if reason == "llm_unavailable":
        return "We could not get a clear AI answer, so we chose the safer level."
    if reason == "poor_air_breathing":
        return ("Poor air quality where you are, a breathing condition in your profile, "
                "and a cough-type symptom.")
    return None


def explain(level: str, reasons: list[str]) -> list[str]:
    texts = [t for t in (reason_text(r) for r in reasons) if t]
    if texts:
        return texts
    if level == "green":
        return ["No warning signs were found."]
    # The AI may raise a level (never lower it), and that leaves no rule id.
    return ["The AI suggested this level. Our rules let the AI raise a level, never lower it."]


def emergency_text(reasons: list[str]) -> str:
    """The fixed text that was shown for a red check (self-harm has its own)."""
    for reason in reasons:
        kind, _, key = reason.partition(":")
        if kind == "red_flag" and key in _FLAGS:
            return _FLAGS[key].response
    return EMERGENCY_RESPONSE
