"""Follow-up rules. Not yet clinically reviewed (see docs/SAFETY_RULES.md).

- Only a yellow check gets a follow-up, 24 hours later.
- Green needs none. Red shows the emergency response instead.
- "Worse" always starts a new full check, so every safety rule runs again.
"""

from dataclasses import dataclass
from datetime import timedelta

FOLLOW_UP_AFTER = timedelta(hours=24)
FOLLOW_UP_LEVELS = ("yellow",)
ANSWERS = ("better", "same", "worse")


@dataclass
class FollowUpOutcome:
    message: str
    next: str  # "done", "doctor" (suggest a doctor) or "new_check" (open the chat)


OUTCOMES = {
    "better": FollowUpOutcome(
        "Good to hear you are feeling better. Check in again if anything changes or something new appears.",
        "done",
    ),
    "same": FollowUpOutcome(
        "It has not improved, so please talk to a doctor soon. If it gets worse, or you notice any "
        "warning sign such as chest pain or trouble breathing, call 112.",
        "doctor",
    ),
    "worse": FollowUpOutcome(
        "Let's check again now. Tell us what has changed, and answer the safety questions. "
        "If you notice any warning sign such as chest pain or trouble breathing, call 112 now.",
        "new_check",
    ),
}


def needs_follow_up(level: str) -> bool:
    return level in FOLLOW_UP_LEVELS
