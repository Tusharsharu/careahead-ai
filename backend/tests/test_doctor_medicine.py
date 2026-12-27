"""Doctor review (Demo) and medicine refill (Demo)."""

from datetime import timedelta

import pytest

from app.db import utcnow
from app.models import MedicineOrder
from app.routes.medicine import order_status
from app.safety.questions import QUESTION_IDS
from tests.conftest import accept_consent, sign_up

ALL_NO = {question_id: "no" for question_id in QUESTION_IDS}
PROFILE = {"age": 40, "medications": [{"name": "Inhaler A", "dose": "2 puffs"}, {"name": "Tablet B"}]}


@pytest.fixture(autouse=True)
def no_key(monkeypatch):
    monkeypatch.setattr("app.ai.claude_available", lambda: False)


@pytest.fixture
def user(client):
    sign_up(client)
    accept_consent(client)
    client.put("/profile", json=PROFILE)
    return client


def check(client, message):
    return client.post("/chat/check", json={"message": message, "answers": ALL_NO}).json()["result"]


def ask_review(client, check_in_id):
    return client.post("/doctor/reviews", json={"check_in_id": check_in_id})


def approved_review(client):
    review = ask_review(client, check(client, "I have fever")["check_in_id"]).json()
    return client.post(f"/doctor/reviews/{review['id']}/decide", json={"decision": "approved"}).json()


# ---- Doctor review ----

def test_review_for_yellow_starts_pending(user):
    r = ask_review(user, check(user, "I have fever")["check_in_id"])
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "pending" and body["demo"] is True
    assert body["summary"]["symptoms"] == ["fever"]
    assert body["summary"]["medicines"] == ["Inhaler A", "Tablet B"]


def test_summary_has_no_name_email_or_message(user):
    body = ask_review(user, check(user, "I have fever since yesterday")["check_in_id"]).json()
    text = str(body["summary"]).lower()
    assert "test user" not in text and "example.com" not in text and "yesterday" not in text


def test_red_check_in_cannot_be_reviewed(user):
    r = ask_review(user, check(user, "I have chest pain")["check_in_id"])
    assert r.status_code == 400
    assert "112" in r.json()["detail"]


def test_green_check_in_cannot_be_reviewed(user):
    assert ask_review(user, check(user, "I feel fine today")["check_in_id"]).status_code == 400


def test_asking_twice_gives_the_same_review(user):
    check_in_id = check(user, "I have fever")["check_in_id"]
    assert ask_review(user, check_in_id).json()["id"] == ask_review(user, check_in_id).json()["id"]
    assert len(user.get("/doctor/reviews").json()) == 1


def test_approve_and_decline_give_fixed_notes(user):
    approved = approved_review(user)
    assert approved["status"] == "approved" and "Demo" in approved["note"]
    review = ask_review(user, check(user, "I have fever")["check_in_id"]).json()
    declined = user.post(f"/doctor/reviews/{review['id']}/decide", json={"decision": "declined"}).json()
    assert declined["status"] == "declined" and "in person" in declined["note"]


def test_cannot_decide_twice(user):
    review = approved_review(user)
    r = user.post(f"/doctor/reviews/{review['id']}/decide", json={"decision": "declined"})
    assert r.status_code == 409


def test_cannot_review_someone_elses_check_in(client):
    sign_up(client, email="one@example.com")
    accept_consent(client)
    check_in_id = check(client, "I have fever")["check_in_id"]
    client.post("/auth/logout")
    sign_up(client, email="two@example.com")
    accept_consent(client)
    assert ask_review(client, check_in_id).status_code == 404


# ---- Medicine refill ----

def test_ordering_is_closed_without_approval(user):
    body = user.get("/medicine").json()
    assert body["allowed"] is False and body["reason"] == "no_approval"
    review = ask_review(user, check(user, "I have fever")["check_in_id"]).json()  # still pending
    r = user.post("/medicine/orders", json={"review_id": review["id"], "medicines": ["Tablet B"]})
    assert r.status_code == 403


def test_declined_review_does_not_open_ordering(user):
    review = ask_review(user, check(user, "I have fever")["check_in_id"]).json()
    user.post(f"/doctor/reviews/{review['id']}/decide", json={"decision": "declined"})
    assert user.get("/medicine").json()["allowed"] is False


def test_approval_opens_ordering_for_profile_medicines(user):
    review = approved_review(user)
    body = user.get("/medicine").json()
    assert body["allowed"] is True and body["review_id"] == review["id"]
    assert [m["name"] for m in body["medicines"]] == ["Inhaler A", "Tablet B"]

    r = user.post("/medicine/orders", json={"review_id": review["id"], "medicines": ["Inhaler A"]})
    assert r.status_code == 200
    assert r.json()["items"] == [{"name": "Inhaler A", "dose": "2 puffs"}]
    assert r.json()["status"] == "placed" and r.json()["demo"] is True


def test_only_profile_medicines_can_be_ordered(user):
    review = approved_review(user)
    r = user.post("/medicine/orders", json={"review_id": review["id"], "medicines": ["Something new"]})
    assert r.status_code == 422


def test_one_order_per_approval(user):
    review = approved_review(user)
    user.post("/medicine/orders", json={"review_id": review["id"], "medicines": ["Tablet B"]})
    r = user.post("/medicine/orders", json={"review_id": review["id"], "medicines": ["Tablet B"]})
    assert r.status_code == 403
    body = user.get("/medicine").json()
    assert body["allowed"] is False and len(body["orders"]) == 1


def test_no_medicines_in_profile(client):
    sign_up(client)
    accept_consent(client)
    approved_review(client)
    body = client.get("/medicine").json()
    assert body["allowed"] is False and body["reason"] == "no_medicines"


@pytest.mark.parametrize("minutes, status", [
    (0, "placed"), (1, "placed"), (3, "packed"), (6, "out_for_delivery"), (11, "delivered"),
])
def test_fake_delivery_timeline(minutes, status):
    order = MedicineOrder(items=[], created_at=utcnow() - timedelta(minutes=minutes))
    assert order_status(order) == status


# ---- Delete my data ----

def test_delete_my_data_removes_everything(user):
    review = approved_review(user)
    user.post("/medicine/orders", json={"review_id": review["id"], "medicines": ["Tablet B"]})
    check(user, "I have fever")  # also leaves an open follow-up
    assert user.delete("/me").status_code == 204
    sign_up(user)
    accept_consent(user)
    assert user.get("/doctor/reviews").json() == []
    assert user.get("/medicine").json()["orders"] == []
    assert user.get("/follow-ups").json() == []
    assert user.get("/check-ins").json() == []
