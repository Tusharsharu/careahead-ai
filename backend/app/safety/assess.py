"""Decide the final green / yellow / red level.

The rules decide, not the LLM:
- The level can only go up. Each input can raise it, nothing can lower it.
- A red flag in the message, an extracted symptom or a "yes" answer is red.
- Missing or unclear information, or no usable LLM result, is at least yellow.
- Fitness band data can raise the level but never lower it.
- Poor air + a breathing condition + a cough-type symptom is at least yellow.
"""

from dataclasses import dataclass, field

from app.safety.questions import ANSWERS, QUESTION_IDS
from app.safety.red_flags import EMERGENCY_RESPONSE, find_red_flags

GREEN, YELLOW, RED = "green", "yellow", "red"
LEVELS = (GREEN, YELLOW, RED)  # lowest to highest


@dataclass
class Assessment:
    level: str
    reasons: list[str] = field(default_factory=list)  # rule ids, never health text
    emergency_response: str | None = None


def check_message(message: str) -> Assessment | None:
    """Step 1 of the chat flow: run before any LLM call.

    Returns a red Assessment with the fixed response if a red flag matches,
    otherwise None (go on and call the LLM).
    """
    flags = find_red_flags(message)
    if not flags:
        return None
    return Assessment(
        level=RED,
        reasons=[f"red_flag:{flag.id}" for flag in flags],
        emergency_response=flags[0].response,
    )


def _raise(current: str, new: str) -> str:
    return max(current, new, key=LEVELS.index)


def assess(
    message: str,
    answers: dict[str, str] | None = None,
    extracted_symptoms: list[str] | None = None,
    llm_level: str | None = None,
    band_level: str | None = None,
    poor_air_breathing: bool = False,
) -> Assessment:
    """The final level. The LLM and band data can only raise it."""
    level = GREEN
    reasons: list[str] = []
    response = None

    # Red flags in the user's words and in what the LLM extracted.
    for text in [message, *(extracted_symptoms or [])]:
        for flag in find_red_flags(text):
            level = RED
            response = response or flag.response
            reason = f"red_flag:{flag.id}"
            if reason not in reasons:
                reasons.append(reason)

    # Fixed warning-sign questions. A missing answer counts as "not sure".
    answers = answers or {}
    for question_id in QUESTION_IDS:
        answer = answers.get(question_id)
        if answer == "yes":
            level = RED
            response = response or EMERGENCY_RESPONSE
            reasons.append(f"question_yes:{question_id}")
        elif answer not in ANSWERS or answer == "not_sure":
            level = _raise(level, YELLOW)
            reasons.append(f"question_unclear:{question_id}")

    # The LLM's suggestion. Missing or invalid means the LLM failed.
    if llm_level in LEVELS:
        level = _raise(level, llm_level)
    else:
        level = _raise(level, YELLOW)
        reasons.append("llm_unavailable")

    # Fitness band insight (demo data).
    if band_level in LEVELS:
        level = _raise(level, band_level)

    # Air quality rule (app/safety/air.py), worked out by the caller.
    if poor_air_breathing:
        level = _raise(level, YELLOW)
        reasons.append("poor_air_breathing")

    return Assessment(level=level, reasons=reasons, emergency_response=response)
