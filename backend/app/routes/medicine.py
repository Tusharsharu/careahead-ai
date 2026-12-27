"""Medicine refill (Demo). Nothing is really ordered or delivered.

Opens only after the demo doctor approves a review. The user can only
refill medicines already in their own profile: CareAhead never suggests,
adds or changes a medicine.
"""

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.consent import user_with_consent
from app.db import get_db, utcnow
from app.models import DoctorReview, MedicineOrder, User

router = APIRouter(prefix="/medicine", tags=["medicine"])

# Fake delivery timeline: (minutes after ordering, step).
STEPS = ((0, "placed"), (2, "packed"), (5, "out_for_delivery"), (10, "delivered"))


class Item(BaseModel):
    name: str
    dose: str | None


class OrderOut(BaseModel):
    id: int
    items: list[Item]
    created_at: datetime
    status: Literal["placed", "packed", "out_for_delivery", "delivered"]
    demo: bool = True


class MedicineOut(BaseModel):
    allowed: bool
    reason: Literal["no_approval", "no_medicines"] | None
    review_id: int | None
    medicines: list[Item]  # from the user's profile
    orders: list[OrderOut]
    demo: bool = True


class OrderIn(BaseModel):
    review_id: int
    medicines: list[str] = Field(min_length=1, max_length=30)


def order_status(order: MedicineOrder) -> str:
    minutes = (utcnow() - order.created_at).total_seconds() / 60
    return [step for after, step in STEPS if minutes >= after][-1]


def order_out(order: MedicineOrder) -> OrderOut:
    return OrderOut(id=order.id, items=[Item(**i) for i in order.items],
                    created_at=order.created_at, status=order_status(order))


def _unused_approval(user: User) -> DoctorReview | None:
    used = {o.review_id for o in user.medicine_orders}
    approved = [r for r in user.doctor_reviews if r.status == "approved" and r.id not in used]
    return approved[-1] if approved else None


@router.get("", response_model=MedicineOut)
def medicine(user: User = Depends(user_with_consent)) -> MedicineOut:
    review = _unused_approval(user)
    medicines = [Item(name=m.name, dose=m.dose) for m in user.medications]
    reason = "no_approval" if review is None else "no_medicines" if not medicines else None
    return MedicineOut(
        allowed=reason is None, reason=reason, review_id=review.id if review else None,
        medicines=medicines, orders=[order_out(o) for o in reversed(user.medicine_orders)],
    )


@router.post("/orders", response_model=OrderOut)
def place_order(
    body: OrderIn, user: User = Depends(user_with_consent), db: Session = Depends(get_db)
) -> OrderOut:
    review = _unused_approval(user)
    if review is None or review.id != body.review_id:
        raise HTTPException(status_code=403, detail="Ordering opens only after the demo doctor approves")

    in_profile = {m.name: m.dose for m in user.medications}
    if any(name not in in_profile for name in body.medicines):
        raise HTTPException(status_code=422, detail="You can only refill medicines in your profile")

    names = list(dict.fromkeys(body.medicines))  # drop repeats, keep order
    order = MedicineOrder(user_id=user.id, review_id=review.id,
                          items=[{"name": n, "dose": in_profile[n]} for n in names])
    db.add(order)
    db.commit()
    return order_out(order)
