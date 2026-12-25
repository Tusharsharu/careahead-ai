"""Tests for the demo AI (used when there is no Claude API key). All data is made up."""

import pytest

from app import ai
from app.demo_ai import demo_check, find_symptoms
from app.safety.questions import QUESTION_IDS

ALL_NO = {question_id: "no" for question_id in QUESTION_IDS}
NO_PROFILE = {"age": 30, "conditions": []}


@pytest.mark.parametrize(
    "message, symptom",
    [
        ("I have a cough", "cough"),
        ("mujhe khansi hai", "cough"),
        ("मुझे खांसी है", "cough"),
        ("kal se bukhar hai", "fever"),
        ("सिर में दर्द है", "headache"),
        ("sir dard ho raha hai", "headache"),
        ("I slept badly", "poor sleep"),
        ("neend nahi aa rahi", "poor sleep"),
    ],
)
def test_finds_symptoms_in_every_language(message, symptom):
    assert symptom in find_symptoms(message)


def test_all_good_is_green():
    result = demo_check("I feel fine today", ALL_NO, NO_PROFILE)
    assert result.suggested_level == "green"
    assert result.symptoms == []


def test_everyday_symptoms_without_condition_are_green():
    assert demo_check("mild cough and cold", ALL_NO, NO_PROFILE).suggested_level == "green"


def test_other_symptoms_are_yellow():
    assert demo_check("I have fever", ALL_NO, NO_PROFILE).suggested_level == "yellow"


def test_symptom_with_long_term_condition_is_yellow():
    result = demo_check("mild cough", ALL_NO, {"age": 35, "conditions": ["Asthma"]})
    assert result.suggested_level == "yellow"
    assert "long-term condition" in result.reply


def test_message_it_cannot_understand_is_yellow():
    assert demo_check("something feels off", ALL_NO, NO_PROFILE).suggested_level == "yellow"


def test_hindi_message_gets_hindi_reply():
    assert "धन्यवाद" in demo_check("मुझे खांसी है", ALL_NO, NO_PROFILE).reply


def test_reply_never_names_a_medicine_or_disease():
    for message in ["cough", "fever", "headache", "I feel fine", "unclear words"]:
        reply = demo_check(message, ALL_NO, NO_PROFILE).reply.lower()
        assert "tablet" not in reply and "mg" not in reply and "paracetamol" not in reply


# The four demo users, end to end, with no API key (demo AI).


@pytest.fixture
def no_key(monkeypatch):
    monkeypatch.setattr(ai, "get_anthropic_api_key", lambda: None)


def demo_user_check(client, demo_user, message):
    client.post("/auth/demo-login", json={"demo_user": demo_user})
    client.post("/consent", json={"health_data": True, "location": False})
    first = client.post("/chat/check", json={"message": message}).json()
    if first["status"] == "result":
        return first["result"]
    return client.post("/chat/check", json={"message": message, "answers": ALL_NO}).json()["result"]


def test_demo_aman_everything_normal_is_green(client, no_key):
    result = demo_user_check(client, "aman", "All good today, feeling fine")
    assert result["level"] == "green"
    assert result["reply_source"] == "demo"
    assert result["ai_used"] is False


def test_demo_priya_low_sleep_no_symptoms_is_green(client, no_key):
    result = demo_user_check(client, "priya", "No symptoms, I just slept less this week")
    assert result["level"] == "green"


def test_demo_rahul_asthma_mild_cough_is_yellow(client, no_key):
    result = demo_user_check(client, "rahul", "Mild cough since two days")
    assert result["level"] == "yellow"


def test_demo_sunita_chest_pain_is_red(client, no_key):
    result = demo_user_check(client, "sunita", "I have chest pain")
    assert result["level"] == "red"
    assert result["reply"] is None
    assert result["reply_source"] is None
