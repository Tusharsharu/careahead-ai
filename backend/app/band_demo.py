"""Demo fitness band data. There is no real band: always labelled "Demo" in the app.

Each demo user gets a fixed 14-day story, so the demo and the tests give the
same result every time. Everyone else gets a normal, steady pattern.
"""

from datetime import date, timedelta

DAYS = 14

# Small day-to-day ups and downs, so the data looks natural (no randomness).
HR_WOBBLE = (0, 1, -1, 2, 0, -2, 1, 0, -1, 1, 2, -1, 0, 1)
SLEEP_WOBBLE = (0, 15, -10, 20, -15, 5, 10, -5, 0, -20, 15, 5, -10, 10)
STEPS_WOBBLE = (0, 5, -8, 10, -3, 6, -5, 2, -6, 8, -2, 4, 0, 3)  # percent

# Usual values: resting heart rate (bpm), sleep (minutes), steps.
USUAL = {
    "aman": (62, 450, 9000),
    "priya": (60, 460, 7500),
    "rahul": (66, 430, 7000),
    "sunita": (70, 420, 6000),
}
DEFAULT_USUAL = (64, 450, 8000)

# The last 3 days for users whose story has a change.
LAST_DAYS = {
    # Priya: short sleep and a raised resting heart rate, no symptoms.
    "priya": {"resting_hr": (68, 69, 70), "sleep_minutes": (320, 300, 330)},
    # Rahul: much less active than usual.
    "rahul": {"steps": (2400, 2100, 2600)},
}


def demo_days(demo_key: str | None, today: date) -> list[dict]:
    """14 days of readings, oldest first, ending today."""
    hr, sleep, steps = USUAL.get(demo_key or "", DEFAULT_USUAL)
    days = []
    for i in range(DAYS):
        days.append({
            "day": today - timedelta(days=DAYS - 1 - i),
            "resting_hr": hr + HR_WOBBLE[i],
            "sleep_minutes": sleep + SLEEP_WOBBLE[i],
            "steps": round(steps * (100 + STEPS_WOBBLE[i]) / 100),
        })

    for field, values in LAST_DAYS.get(demo_key or "", {}).items():
        for offset, value in enumerate(values):
            days[DAYS - len(values) + offset][field] = value
    return days
