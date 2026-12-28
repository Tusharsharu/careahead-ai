"""Slow down password guessing on sign-in.

After MAX_FAILURES wrong passwords for one email within WINDOW, that email is
blocked for WINDOW. A correct sign-in clears the count.

The counts live in memory, so a server restart clears them. That is enough for
this prototype, which runs as a single server.
"""

import time

MAX_FAILURES = 5
WINDOW = 15 * 60  # seconds

_failures: dict[str, list[float]] = {}


def _now() -> float:
    return time.monotonic()


def _recent(email: str) -> list[float]:
    cutoff = _now() - WINDOW
    recent = [t for t in _failures.get(email, []) if t > cutoff]
    if recent:
        _failures[email] = recent
    else:
        _failures.pop(email, None)
    return recent


def is_blocked(email: str) -> bool:
    return len(_recent(email)) >= MAX_FAILURES


def record_failure(email: str) -> None:
    _failures[email] = _recent(email) + [_now()]


def clear(email: str) -> None:
    _failures.pop(email, None)


def reset_all() -> None:
    """Used by tests."""
    _failures.clear()
