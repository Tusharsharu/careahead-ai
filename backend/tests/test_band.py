"""Fitness band (Demo): baseline rules, demo data, the route and the demo users."""

from datetime import date

import pytest

from app.band_demo import DAYS, demo_days
from app.safety.band_rules import Day, analyse
from app.safety.questions import QUESTION_IDS
from tests.conftest import accept_consent, sign_up

ALL_NO = {question_id: "no" for question_id in QUESTION_IDS}
TODAY = date(2026, 12, 26)


def as_days(rows):
    return [Day(r["resting_hr"], r["sleep_minutes"], r["steps"]) for r in rows]


def steady(n=14, hr=60, sleep=450, steps=8000):
    return [Day(hr, sleep, steps) for _ in range(n)]


def metrics(insight):
    return {c.metric for c in insight.changes}


# ---- Baseline rules ----

def test_steady_data_has_no_changes():
    insight = analyse(steady())
    assert insight.enough_data and not insight.check_in


def test_too_few_days_gives_no_insight():
    insight = analyse(steady(n=9))
    assert not insight.enough_data and not insight.check_in


def test_three_short_nights_are_a_change():
    days = steady()[:-3] + [Day(60, 330, 8000)] * 3
    insight = analyse(days)
    assert metrics(insight) == {"sleep"}
    assert insight.check_in


def test_change_on_only_two_of_three_days_is_ignored():
    days = steady()[:-3] + [Day(60, 330, 8000), Day(60, 450, 8000), Day(60, 330, 8000)]
    assert not analyse(days).check_in


def test_small_dips_are_ignored():
    # 10% less sleep, 4 bpm higher, 40% fewer steps: all below the thresholds.
    days = steady()[:-3] + [Day(64, 405, 4800)] * 3
    assert not analyse(days).check_in


def test_higher_resting_heart_rate_is_a_change():
    days = steady()[:-3] + [Day(65, 450, 8000)] * 3
    assert metrics(analyse(days)) == {"resting_hr"}


def test_change_text_gives_usual_and_recent():
    days = steady()[:-3] + [Day(60, 300, 8000)] * 3
    text = analyse(days).changes[0].text
    assert "5 h 00 min" in text and "7 h 30 min" in text


# ---- Demo data ----

def test_demo_data_is_14_days_ending_today():
    rows = demo_days("aman", TODAY)
    assert len(rows) == DAYS
    assert rows[-1]["day"] == TODAY and rows[0]["day"] < rows[-1]["day"]


@pytest.mark.parametrize("key, expected", [
    ("aman", set()),
    ("priya", {"sleep", "resting_hr"}),
    ("rahul", {"steps"}),
    ("sunita", set()),
    (None, set()),  # a normal user
])
def test_demo_stories(key, expected):
    assert metrics(analyse(as_days(demo_days(key, TODAY)))) == expected


# ---- The route ----

@pytest.fixture
def user(client):
    sign_up(client)
    accept_consent(client)
    return client


def test_band_needs_consent(client):
    sign_up(client)
    assert client.get("/band").status_code == 403
    assert client.post("/band/connect").status_code == 403


def test_not_connected_at_first(user):
    assert user.get("/band").json() == {"connected": False, "demo": True, "days": [], "insight": None}


def test_connect_loads_14_demo_days(user):
    body = user.post("/band/connect").json()
    assert body["connected"] and body["demo"]
    assert len(body["days"]) == 14
    assert body["insight"]["check_in"] is False
    assert len(user.get("/band").json()["days"]) == 14


def test_connecting_twice_does_not_double_the_data(user):
    user.post("/band/connect")
    assert len(user.post("/band/connect").json()["days"]) == 14


def test_disconnect_removes_the_data(user):
    user.post("/band/connect")
    assert user.delete("/band").status_code == 204
    assert user.get("/band").json()["connected"] is False


def test_delete_my_data_removes_band_data(client):
    sign_up(client)
    accept_consent(client)
    client.post("/band/connect")
    client.delete("/me")
    sign_up(client)
    accept_consent(client)
    assert client.get("/band").json()["connected"] is False


# ---- Demo users ----

@pytest.fixture
def no_key(monkeypatch):
    monkeypatch.setattr("app.ai.claude_available", lambda: False)


def demo(client, key):
    client.post("/auth/demo-login", json={"demo_user": key})
    accept_consent(client)
    return client.post("/band/connect").json()["insight"]


def chat(client, message):
    body = client.post("/chat/check", json={"message": message, "answers": ALL_NO}).json()
    return body["result"]["level"]


def test_demo_aman_no_alert(client, no_key):
    assert demo(client, "aman")["check_in"] is False


def test_demo_priya_check_in_then_green(client, no_key):
    insight = demo(client, "priya")
    assert insight["check_in"] is True
    assert insight["why_shown"]
    assert chat(client, "I feel fine, no symptoms") == "green"


def test_demo_rahul_low_activity_check_in_then_yellow(client, no_key):
    insight = demo(client, "rahul")
    assert [c["metric"] for c in insight["changes"]] == ["steps"]
    assert chat(client, "mild cough") == "yellow"


def test_demo_sunita_normal_band_does_not_cancel_red(client, no_key):
    assert demo(client, "sunita")["check_in"] is False
    assert chat(client, "I have chest pain") == "red"
