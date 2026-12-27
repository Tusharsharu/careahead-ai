"""Follow-ups: only after yellow, 24 hours later, and what each answer does."""

from datetime import timedelta

import pytest

from app.db import utcnow
from app.safety.questions import QUESTION_IDS
from tests.conftest import accept_consent, sign_up

ALL_NO = {question_id: "no" for question_id in QUESTION_IDS}


@pytest.fixture(autouse=True)
def no_key(monkeypatch):
    monkeypatch.setattr("app.ai.claude_available", lambda: False)  # use the demo AI


@pytest.fixture
def user(client):
    sign_up(client)
    accept_consent(client)
    return client


@pytest.fixture
def demo_user(client):
    client.post("/auth/demo-login", json={"demo_user": "aman"})
    accept_consent(client)
    return client


def check(client, message):
    return client.post("/chat/check", json={"message": message, "answers": ALL_NO}).json()["result"]


def yellow(client):
    return check(client, "I have fever")  # demo AI: fever is yellow


def test_yellow_gets_a_follow_up_in_24_hours(user):
    result = yellow(user)
    assert result["level"] == "yellow"
    [follow_up] = user.get("/follow-ups").json()
    assert follow_up["check_in_id"] == result["check_in_id"]
    assert follow_up["due"] is False
    assert result["follow_up_due_at"] == follow_up["due_at"]


def test_green_gets_no_follow_up(user):
    result = check(user, "I feel fine today")
    assert result["level"] == "green" and result["follow_up_due_at"] is None
    assert user.get("/follow-ups").json() == []


def test_red_gets_no_follow_up(user):
    result = check(user, "I have chest pain")
    assert result["level"] == "red" and result["follow_up_due_at"] is None
    assert user.get("/follow-ups").json() == []


def test_new_yellow_replaces_the_old_follow_up(user):
    yellow(user)
    second = yellow(user)
    follow_ups = user.get("/follow-ups").json()
    assert [f["check_in_id"] for f in follow_ups] == [second["check_in_id"]]


def test_cannot_answer_before_it_is_due(user):
    yellow(user)
    [follow_up] = user.get("/follow-ups").json()
    r = user.post(f"/follow-ups/{follow_up['id']}/answer", json={"answer": "better"})
    assert r.status_code == 400


def test_only_demo_users_can_skip_the_wait(user):
    yellow(user)
    [follow_up] = user.get("/follow-ups").json()
    assert user.post(f"/follow-ups/{follow_up['id']}/due-now").status_code == 403


def due_follow_up(client):
    yellow(client)
    [follow_up] = client.get("/follow-ups").json()
    body = client.post(f"/follow-ups/{follow_up['id']}/due-now").json()
    assert body["due"] is True
    return follow_up["id"]


@pytest.mark.parametrize("answer, next_step", [
    ("better", "done"), ("same", "doctor"), ("worse", "new_check"),
])
def test_answers(demo_user, answer, next_step):
    follow_up_id = due_follow_up(demo_user)
    r = demo_user.post(f"/follow-ups/{follow_up_id}/answer", json={"answer": answer})
    assert r.status_code == 200
    assert r.json()["next"] == next_step
    assert demo_user.get("/follow-ups").json() == []


def test_same_and_worse_mention_112(demo_user):
    for answer in ("same", "worse"):
        follow_up_id = due_follow_up(demo_user)
        message = demo_user.post(f"/follow-ups/{follow_up_id}/answer", json={"answer": answer}).json()["message"]
        assert "112" in message


def test_cannot_answer_twice(demo_user):
    follow_up_id = due_follow_up(demo_user)
    demo_user.post(f"/follow-ups/{follow_up_id}/answer", json={"answer": "better"})
    r = demo_user.post(f"/follow-ups/{follow_up_id}/answer", json={"answer": "worse"})
    assert r.status_code == 409


def test_unknown_answer_is_refused(demo_user):
    follow_up_id = due_follow_up(demo_user)
    r = demo_user.post(f"/follow-ups/{follow_up_id}/answer", json={"answer": "fine"})
    assert r.status_code == 422


def test_cannot_see_or_answer_someone_elses_follow_up(client):
    client.post("/auth/demo-login", json={"demo_user": "aman"})
    accept_consent(client)
    follow_up_id = due_follow_up(client)
    client.post("/auth/logout")
    client.post("/auth/demo-login", json={"demo_user": "priya"})
    accept_consent(client)
    assert client.get("/follow-ups").json() == []
    r = client.post(f"/follow-ups/{follow_up_id}/answer", json={"answer": "better"})
    assert r.status_code == 404


def test_history_lists_check_ins_newest_first(user):
    check(user, "I feel fine today")
    yellow(user)
    history = user.get("/check-ins").json()
    assert [c["level"] for c in history] == ["yellow", "green"]
    assert history[0]["follow_up"] is not None and history[1]["follow_up"] is None
    assert "message" not in history[0]


def test_follow_up_is_due_after_24_hours():
    from app.models import FollowUp
    from app.routes.check_ins import follow_up_out

    f = FollowUp(id=1, check_in_id=1, due_at=utcnow() - timedelta(seconds=1), answer=None)
    assert follow_up_out(f).due is True
    f.due_at = utcnow() + timedelta(hours=1)
    assert follow_up_out(f).due is False
