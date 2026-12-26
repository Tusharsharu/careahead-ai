"""Tests for the chat check. Claude is replaced by a fake, so no real API call is made."""

import pytest

from app import ai
from app.db import get_db
from app.models import CheckIn
from app.safety.questions import QUESTION_IDS
from tests.conftest import accept_consent, sign_up

ALL_NO = {question_id: "no" for question_id in QUESTION_IDS}


class FakeClaude:
    """Stands in for ai.ask_claude and remembers whether it was called."""

    def __init__(self, result):
        self.result = result
        self.calls = []

    def __call__(self, message, answers, profile):
        self.calls.append({"message": message, "answers": answers, "profile": profile})
        return self.result


def claude_says(level="green", symptoms=(), reply="Take rest and drink water."):
    return ai.ValidatedCheck(reply=reply, symptoms=list(symptoms), suggested_level=level)


@pytest.fixture
def user(client):
    sign_up(client)
    accept_consent(client)
    return client


@pytest.fixture
def fake(monkeypatch):
    def install(result):
        fake_claude = FakeClaude(result)
        monkeypatch.setattr(ai, "claude_available", lambda: True)
        monkeypatch.setattr(ai, "ask_claude", fake_claude)
        return fake_claude

    return install


def check(client, message, answers=None):
    body = {"message": message}
    if answers is not None:
        body["answers"] = answers
    return client.post("/chat/check", json=body)


def test_chat_needs_consent(client):
    sign_up(client)
    assert check(client, "I have a cold").status_code == 403


def test_red_flag_skips_claude_and_returns_112(user, fake):
    claude = fake(claude_says("green"))
    response = check(user, "seene mein dard ho raha hai").json()
    assert response["status"] == "result"
    assert response["result"]["level"] == "red"
    assert "112" in response["result"]["next_step"]
    assert response["result"]["ai_used"] is False
    assert claude.calls == []


def test_no_red_flag_asks_warning_questions_first(user, fake):
    claude = fake(claude_says("green"))
    response = check(user, "I have a runny nose").json()
    assert response["status"] == "questions"
    assert [q["id"] for q in response["questions"]] == list(QUESTION_IDS)
    assert claude.calls == []


def test_all_clear_with_green_from_claude_is_green(user, fake):
    fake(claude_says("green", ["runny nose"]))
    result = check(user, "I have a runny nose", ALL_NO).json()["result"]
    assert result["level"] == "green"
    assert result["reply"] == "Take rest and drink water."
    assert result["symptoms"] == ["runny nose"]
    assert result["ai_used"] is True
    assert result["reply_source"] == "claude"


def test_yes_to_a_question_is_red_even_if_claude_says_green(user, fake):
    fake(claude_says("green"))
    result = check(user, "I feel strange", {**ALL_NO, "breathing": "yes"}).json()["result"]
    assert result["level"] == "red"
    assert result["reply"] is None
    assert "112" in result["next_step"]


def test_not_sure_is_yellow(user, fake):
    fake(claude_says("green"))
    result = check(user, "I feel dizzy", {**ALL_NO, "fainting": "not_sure"}).json()["result"]
    assert result["level"] == "yellow"


def test_claude_cannot_lower_a_red_flag_in_its_symptoms(user, fake):
    fake(claude_says("green", ["shortness of breath"]))
    result = check(user, "feeling off since morning", ALL_NO).json()["result"]
    assert result["level"] == "red"


def test_claude_failure_is_yellow(user, fake):
    fake(None)
    result = check(user, "I have a runny nose", ALL_NO).json()["result"]
    assert result["level"] == "yellow"
    assert result["ai_used"] is False
    assert "safety rules" in result["reply"]


def test_claude_red_suggestion_is_red_with_112(user, fake):
    fake(claude_says("red"))
    result = check(user, "something feels very wrong", ALL_NO).json()["result"]
    assert result["level"] == "red"
    assert "112" in result["next_step"]


def test_bad_answer_value_is_rejected(user, fake):
    fake(claude_says("green"))
    assert check(user, "I have a cold", {**ALL_NO, "breathing": "maybe"}).status_code == 422


def test_profile_sent_to_claude_has_no_name_or_email(user, fake):
    user.put("/profile", json={"age": 30, "conditions": [{"name": "Asthma"}]})
    claude = fake(claude_says("yellow"))
    check(user, "mild cough", ALL_NO)
    profile = claude.calls[0]["profile"]
    assert profile["age"] == 30
    assert profile["conditions"] == ["Asthma"]
    assert "name" not in profile and "email" not in profile


def test_check_in_is_saved_with_level(user, fake, client):
    fake(claude_says("yellow", ["mild cough"]))
    result = check(user, "mild cough", ALL_NO).json()["result"]
    db = next(client.app.dependency_overrides[get_db]())
    saved = db.get(CheckIn, result["check_in_id"])
    assert saved.level == "yellow"
    assert saved.symptoms == ["mild cough"]
    assert saved.ai_used is True


def test_deleting_account_deletes_check_ins(user, fake, client):
    fake(claude_says("green"))
    check(user, "runny nose", ALL_NO)
    assert user.delete("/me").status_code == 204
    db = next(client.app.dependency_overrides[get_db]())
    assert db.query(CheckIn).count() == 0


# ask_claude itself


def test_ask_claude_without_key_returns_none(monkeypatch):
    monkeypatch.setattr(ai, "get_anthropic_api_key", lambda: None)
    assert ai.ask_claude("runny nose", ALL_NO, {}) is None


def test_ask_claude_returns_none_when_the_api_fails(monkeypatch):
    class BrokenClient:
        class beta:
            class messages:
                @staticmethod
                def parse(**kwargs):
                    raise RuntimeError("network down")

    monkeypatch.setattr(ai, "_client", lambda: BrokenClient())
    assert ai.ask_claude("runny nose", ALL_NO, {}) is None


def test_prompt_wraps_the_message_and_has_no_name():
    prompt = ai.build_prompt("I have a cold", ALL_NO, {"age": 30})
    assert "<user_message>\nI have a cold\n</user_message>" in prompt
    assert "name" not in prompt


def test_last_check_gives_only_level_and_time(user, fake):
    assert user.get("/chat/last").json() is None
    check(user, "I have chest pain")
    body = user.get("/chat/last").json()
    assert set(body) == {"level", "created_at"}
    assert body["level"] == "red"
