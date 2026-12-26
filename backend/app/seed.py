"""Fictional demo users for the hackathon demo and the automated tests.

These are not real people and the data is not real health data. Each user
is created the first time someone signs in as them, so "Delete all my data"
on a demo user simply resets them.
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import MedicalCondition, User, UserLocation, UserProfile

DEMO_USERS = {
    "aman": {"name": "Aman", "age": 28, "conditions": [], "city": "bengaluru"},
    "priya": {"name": "Priya", "age": 31, "conditions": [], "city": "mumbai"},
    "rahul": {"name": "Rahul", "age": 35, "conditions": ["Asthma"], "city": "delhi"},
    "sunita": {"name": "Sunita", "age": 52, "conditions": [], "city": "pune"},
}

# Fixed demo air quality (US AQI), so the demo works the same on any day.
# Shown with a "Demo" label. Everyone else gets the real air quality.
DEMO_AQI = {"rahul": 172}

DEMO_DOMAIN = "@demo.invalid"


def demo_key(user: User) -> str | None:
    """The demo user key, such as "rahul", or None for a normal user."""
    if not user.is_demo or not user.email.endswith(DEMO_DOMAIN):
        return None
    key = user.email.removesuffix(DEMO_DOMAIN)
    return key if key in DEMO_USERS else None


def get_or_create_demo_user(db: Session, key: str) -> User:
    data = DEMO_USERS[key]
    # ".invalid" is a reserved domain, so these emails can never be real.
    email = f"{key}{DEMO_DOMAIN}"
    user = db.scalar(select(User).where(User.email == email))
    if user:
        if user.location is None:  # demo users made before cities were added
            user.location = UserLocation(city=data["city"])
            db.commit()
        return user

    user = User(name=data["name"], email=email, password_hash=None, is_demo=True)
    user.profile = UserProfile(age=data["age"])
    user.conditions = [MedicalCondition(name=name) for name in data["conditions"]]
    user.location = UserLocation(city=data["city"])
    db.add(user)
    db.commit()
    return user
