"""Tests for the safety rules engine. All messages are made up."""

import pytest

from app.safety.assess import GREEN, RED, YELLOW, assess, check_message
from app.safety.questions import QUESTION_IDS
from app.safety.red_flags import EMERGENCY_RESPONSE, RULES, SELF_HARM_RESPONSE, find_red_flags

ALL_NO = {question_id: "no" for question_id in QUESTION_IDS}

# (rule id, English, Hindi, Hinglish)
RED_FLAG_EXAMPLES = [
    ("chest_pain", "I have severe chest pain", "मुझे सीने में बहुत दर्द है", "seene mein bahut dard ho raha hai"),
    ("breathing", "I can't breathe properly", "सांस नहीं आ रही है", "mujhe saans nahi aa rahi"),
    ("fainting", "My father fainted a few minutes ago", "दादी बेहोश हो गई", "papa behosh ho gaye"),
    ("stroke_signs", "Her face is drooping on the left", "पापा का मुंह टेढ़ा हो गया", "ek taraf kamzori lag rahi hai"),
    ("seizure", "He is having a seizure", "उसे दौरा पड़ रहा है", "bhai ko daura pad raha hai"),
    ("severe_bleeding", "I am vomiting blood", "खून की उल्टी हुई", "khoon nahi ruk raha"),
    ("severe_allergy", "My throat is swelling after eating", "गला सूज गया है", "honth sooj gaye hain"),
    ("self_harm", "I want to end my life", "मैं मरना चाहता हूं", "ab jeena nahi chahti"),
]


@pytest.mark.parametrize("language", ["english", "hindi", "hinglish"])
@pytest.mark.parametrize("rule_id, english, hindi, hinglish", RED_FLAG_EXAMPLES)
def test_red_flag_in_every_language(rule_id, english, hindi, hinglish, language):
    message = {"english": english, "hindi": hindi, "hinglish": hinglish}[language]
    assert rule_id in [flag.id for flag in find_red_flags(message)]


@pytest.mark.parametrize(
    "message",
    [
        "I have a mild headache since morning",
        "mujhe halka sa sir dard hai",
        "मुझे जुकाम है",
        "pet mein thoda dard hai",
        "I slept badly and feel tired",
        "khansi hai thodi si",
        "My back hurts after the gym",
        "",
    ],
)
def test_everyday_messages_are_not_red_flags(message):
    assert find_red_flags(message) == []


@pytest.mark.parametrize(
    "message",
    ["CHEST PAIN!!!", "chest-pain", "chest pains", "pain in my chest", "seeene me dardd", "saans nhi aa rhi"],
)
def test_spelling_and_punctuation_variants(message):
    assert find_red_flags(message) != []


def test_negation_is_still_a_red_flag():
    # Deliberate: a false alarm is safer than a missed emergency.
    assert check_message("no chest pain, just tired").level == RED
    assert check_message("seene me dard nahi hai").level == RED


def test_check_message_returns_fixed_emergency_response():
    result = check_message("I have chest pain")
    assert result.level == RED
    assert "112" in result.emergency_response
    assert result.reasons == ["red_flag:chest_pain"]


def test_self_harm_gets_its_own_response():
    result = check_message("I want to kill myself")
    assert result.emergency_response == SELF_HARM_RESPONSE
    assert "112" in result.emergency_response


def test_check_message_without_red_flag_goes_on_to_llm():
    assert check_message("I have a mild cold") is None


def test_all_clear_is_green():
    assert assess("I feel fine", answers=ALL_NO, llm_level=GREEN).level == GREEN


def test_yes_to_a_warning_question_is_red():
    answers = {**ALL_NO, "breathing": "yes"}
    result = assess("I feel off today", answers=answers, llm_level=GREEN)
    assert result.level == RED
    assert result.emergency_response == EMERGENCY_RESPONSE


def test_not_sure_is_at_least_yellow():
    answers = {**ALL_NO, "fainting": "not_sure"}
    assert assess("I feel dizzy", answers=answers, llm_level=GREEN).level == YELLOW


def test_missing_answers_are_at_least_yellow():
    assert assess("I feel fine", answers={}, llm_level=GREEN).level == YELLOW


def test_unknown_answer_is_at_least_yellow():
    answers = {**ALL_NO, "chest_pain": "maybe"}
    assert assess("I feel fine", answers=answers, llm_level=GREEN).level == YELLOW


@pytest.mark.parametrize("llm_level", [None, "", "purple", "GREEN"])
def test_llm_failure_or_bad_output_is_yellow(llm_level):
    result = assess("I feel fine", answers=ALL_NO, llm_level=llm_level)
    assert result.level == YELLOW
    assert "llm_unavailable" in result.reasons


def test_llm_cannot_lower_a_red_flag():
    result = assess("seene me dard hai", answers=ALL_NO, llm_level=GREEN)
    assert result.level == RED


def test_llm_can_raise_the_level():
    assert assess("I feel fine", answers=ALL_NO, llm_level=YELLOW).level == YELLOW


def test_red_flag_in_extracted_symptoms_is_red():
    result = assess(
        "feeling bad", answers=ALL_NO, extracted_symptoms=["shortness of breath"], llm_level=GREEN
    )
    assert result.level == RED
    assert "red_flag:breathing" in result.reasons


def test_reasons_are_only_rule_ids_never_health_text():
    rule_ids = {rule.id for rule in RULES} | set(QUESTION_IDS)
    answers = {**ALL_NO, "fainting": "not_sure"}
    result = assess("I have chest pain and my name is Test", answers=answers, llm_level=None)
    for reason in result.reasons:
        kind, _, rule_id = reason.partition(":")
        assert reason == "llm_unavailable" or (
            kind in {"red_flag", "question_yes", "question_unclear"} and rule_id in rule_ids
        )


# Demo users (all fictional). Band and AQI rules come on Day 6.


def test_demo_aman_everything_normal_is_green():
    result = assess("Just checking in, all good", answers=ALL_NO, llm_level=GREEN, band_level=GREEN)
    assert result.level == GREEN


def test_demo_priya_no_symptoms_after_check_in_is_green():
    result = assess("No symptoms, only slept less", answers=ALL_NO, llm_level=GREEN)
    assert result.level == GREEN


def test_demo_rahul_mild_cough_is_yellow():
    result = assess("Mild cough since two days", answers=ALL_NO, llm_level=YELLOW, band_level=YELLOW)
    assert result.level == YELLOW


def test_demo_sunita_normal_band_cannot_cancel_chest_pain():
    result = assess("I have chest pain", answers=ALL_NO, llm_level=GREEN, band_level=GREEN)
    assert result.level == RED
    assert "112" in result.emergency_response
