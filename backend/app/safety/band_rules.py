"""Fitness band rules: compare the last few days with the user's own normal.

These are demo thresholds we chose for the prototype. They are not clinical
thresholds and are not yet clinically reviewed (see docs/SAFETY_RULES.md).

A band pattern never sets a level by itself. It only asks the user to do a
symptom check-in, and the chat rules decide the level from that. Band data
can never lower a level, and normal band data never cancels a red flag.
"""

from dataclasses import dataclass
from statistics import median

RECENT_DAYS = 3  # the "recent" days, which must all show the change
MIN_BASELINE_DAYS = 7  # fewer days than this: no insight, not enough data

SLEEP_DROP = 0.20  # recent sleep at least 20% below the usual
RESTING_HR_RISE = 5  # recent resting heart rate at least 5 bpm above the usual
STEPS_DROP = 0.50  # recent steps at least 50% below the usual


@dataclass
class Day:
    resting_hr: int
    sleep_minutes: int
    steps: int


@dataclass
class Change:
    metric: str  # "sleep", "resting_hr" or "steps"
    usual: int
    recent: int  # average of the recent days
    text: str  # what changed, in plain words


@dataclass
class BandInsight:
    enough_data: bool
    changes: list[Change]

    @property
    def check_in(self) -> bool:
        return bool(self.changes)


def _hours(minutes: int) -> str:
    return f"{minutes // 60} h {minutes % 60:02d} min"


def analyse(days: list[Day]) -> BandInsight:
    """`days` is oldest first. The last RECENT_DAYS are compared with the days before."""
    if len(days) < RECENT_DAYS + MIN_BASELINE_DAYS:
        return BandInsight(enough_data=False, changes=[])

    baseline, recent = days[:-RECENT_DAYS], days[-RECENT_DAYS:]
    changes: list[Change] = []

    def usual(field: str) -> int:
        return round(median(getattr(d, field) for d in baseline))

    def average(field: str) -> int:
        return round(sum(getattr(d, field) for d in recent) / len(recent))

    sleep = usual("sleep_minutes")
    if all(d.sleep_minutes <= sleep * (1 - SLEEP_DROP) for d in recent):
        changes.append(Change(
            "sleep", sleep, average("sleep_minutes"),
            f"You slept about {_hours(average('sleep_minutes'))} a night for the last "
            f"{RECENT_DAYS} nights. Your usual is about {_hours(sleep)}.",
        ))

    heart = usual("resting_hr")
    if all(d.resting_hr >= heart + RESTING_HR_RISE for d in recent):
        changes.append(Change(
            "resting_hr", heart, average("resting_hr"),
            f"Your resting heart rate was about {average('resting_hr')} bpm for the last "
            f"{RECENT_DAYS} days. Your usual is about {heart} bpm.",
        ))

    steps = usual("steps")
    if all(d.steps <= steps * (1 - STEPS_DROP) for d in recent):
        changes.append(Change(
            "steps", steps, average("steps"),
            f"You walked about {average('steps'):,} steps a day for the last {RECENT_DAYS} days. "
            f"Your usual is about {steps:,}.",
        ))

    return BandInsight(enough_data=True, changes=changes)


WHY_SHOWN = (
    f"We show this because it is different from your own usual for {RECENT_DAYS} days in a row. "
    "It is a pattern in your band data, not a diagnosis. Many everyday things, like a busy week, "
    "can cause it."
)
