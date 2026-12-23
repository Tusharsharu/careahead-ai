"""Fictional demo users for the hackathon demo and the automated tests.

These are not real people and the data is not real health data. Each user
is created the first time someone signs in as them, so "Delete all my data"
on a demo user simply resets them.
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import MedicalCondition, User, UserProfile

DEMO_USERS = {
    "aman": {"name": "Aman", "age": 28, "conditions": []},
    "priya": {"name": "Priya", "age": 31, "conditions": []},
    "rahul": {"name": "Rahul", "age": 35, "conditions": ["Asthma"]},
    "sunita": {"name": "Sunita", "age": 52, "conditions": []},
}


def get_or_create_demo_user(db: Session, key: str) -> User:
    data = DEMO_USERS[key]
    # ".invalid" is a reserved domain, so these emails can never be real.
    email = f"{key}@demo.invalid"
    user = db.scalar(select(User).where(User.email == email))
    if user:
        return user

    user = User(name=data["name"], email=email, password_hash=None, is_demo=True)
    user.profile = UserProfile(age=data["age"])
    user.conditions = [MedicalCondition(name=name) for name in data["conditions"]]
    db.add(user)
    db.commit()
    return user
