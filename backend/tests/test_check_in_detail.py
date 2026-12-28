"""The past-check screen: GET /check-ins/{id}."""

import pytest

from app.safety.questions import QUESTION_IDS, WARNING_QUESTIONS
from app.safety.reason_text import explain, reason_text
from app.safety.red_flags import EMERGENCY_RESPONSE, SELF_HARM_RESPONSE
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


def check(client, message, answers=ALL_NO):
    return client.post("/chat/check", json={"message": message, "answers": answers}).json()["result"]


def detail(client, check_in_id):
    return client.get(f"/check-ins/{check_in_id}")


def test_yellow_detail_shows_words_answers_reply_and_reason(user):
    result = check(user, "I have fever")
    body = detail(user, result["check_in_id"]).json()
    assert body["level"] == "yellow"
    assert body["message"] == "I have fever"
    assert body["reply"] and body["reply_source"] == "demo"
    assert "talk to a doctor soon" in body["next_step"]
    assert [a["answer"] for a in body["answers"]] == ["no"] * len(WARNING_QUESTIONS)
    assert body["answers"][0]["question"] == WARNING_QUESTIONS[0].text
    assert body["follow_up"] is not None
    assert body["why"]


def test_green_detail_says_no_warning_signs(user):
    result = check(user, "I feel fine today")
    body = detail(user, result["check_in_id"]).json()
    assert body["level"] == "green"
    assert body["why"] == ["No warning signs were found."]


def test_red_detail_hides_the_reply_and_shows_the_fixed_emergency_text(user):
    result = check(user, "I have chest pain")
    body = detail(user, result["check_in_id"]).json()
    assert body["level"] == "red"
    assert body["reply"] is None and body["reply_source"] is None
    assert body["next_step"] == EMERGENCY_RESPONSE
    assert "chest pain" in body["why"][0]


def test_red_from_a_yes_answer_explains_the_question(user):
    answers = {**ALL_NO, "breathing": "yes"}
    result = check(user, "I feel odd", answers)
    body = detail(user, result["check_in_id"]).json()
    assert body["level"] == "red"
    assert body["next_step"] == EMERGENCY_RESPONSE
    assert any('"yes"' in w and "breathing" in w for w in body["why"])


def test_self_harm_keeps_its_own_text():
    from app.safety.reason_text import emergency_text

    assert emergency_text(["red_flag:self_harm"]) == SELF_HARM_RESPONSE
    assert "112" in emergency_text([])


def test_another_users_check_is_not_found(client):
    sign_up(client, email="first@example.com")
    accept_consent(client)
    result = check(client, "I have fever")
    client.post("/auth/logout")
    sign_up(client, email="second@example.com")
    accept_consent(client)
    assert detail(client, result["check_in_id"]).status_code == 404
    assert detail(client, 999999).status_code == 404


def test_reason_texts_never_show_raw_ids():
    for reason in ["red_flag:chest_pain", "question_yes:breathing", "question_unclear:fainting",
                   "llm_unavailable", "poor_air_breathing"]:
        text = reason_text(reason)
        assert text and ":" not in text.split(" ")[0] and "_" not in text
    assert reason_text("something_new") is None
    assert explain("yellow", ["something_new"])  # falls back to a plain sentence
