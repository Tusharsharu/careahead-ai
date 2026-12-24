"""Fixed warning-sign questions.

We always ask these, as well as reading the user's own words, because
people do not always mention a warning sign unless asked.

Answers: "yes" -> red, "not_sure" -> at least yellow, "no" -> no change.
Not yet clinically reviewed, see docs/SAFETY_RULES.md.
"""

from dataclasses import dataclass

ANSWERS = ("yes", "no", "not_sure")


@dataclass(frozen=True)
class WarningQuestion:
    id: str
    text: str


WARNING_QUESTIONS = (
    WarningQuestion("chest_pain", "Do you have chest pain, pressure or tightness?"),
    WarningQuestion("breathing", "Are you having trouble breathing?"),
    WarningQuestion("fainting", "Have you fainted or felt like you might pass out?"),
    WarningQuestion(
        "stroke_signs",
        "Is one side of your face drooping, or one arm or leg suddenly weak or numb?",
    ),
    WarningQuestion("severe_bleeding", "Is there heavy bleeding that will not stop?"),
)

QUESTION_IDS = tuple(question.id for question in WARNING_QUESTIONS)
