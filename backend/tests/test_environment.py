"""Weather and air quality: AQI rules, Open-Meteo handling, the route and the chat rule.

Open-Meteo is never called: conftest.py replaces it, and these tests use fakes.
"""

import httpx
import pytest

from app import ai, environment
from app.environment import Conditions
from app.environment import fetch_conditions as real_fetch_conditions
from app.safety.air import (
    air_alert,
    aqi_category,
    has_breathing_condition,
    is_poor,
    poor_air_with_breathing_symptom,
)
from app.safety.assess import RED, YELLOW, assess
from app.safety.questions import QUESTION_IDS
from tests.conftest import accept_consent, sign_up

ALL_NO = {question_id: "no" for question_id in QUESTION_IDS}


def conditions(aqi=40):
    return Conditions(temperature_c=21.5, humidity=60, weather="Cloudy", us_aqi=aqi, pm2_5=10.0)


@pytest.fixture
def weather(monkeypatch):
    """Set the fake Open-Meteo result: weather(aqi=...) or weather(None) for a failure."""
    def install(aqi=40):
        result = None if aqi is None else conditions(aqi)
        monkeypatch.setattr(environment, "fetch_conditions", lambda city: result)
    return install


# ---- AQI rules ----

@pytest.mark.parametrize("aqi, category", [
    (0, "Good"), (50, "Good"), (51, "Moderate"), (100, "Moderate"),
    (101, "Unhealthy for sensitive groups"), (150, "Unhealthy for sensitive groups"),
    (151, "Unhealthy"), (200, "Unhealthy"), (201, "Very unhealthy"), (300, "Very unhealthy"),
    (301, "Hazardous"), (500, "Hazardous"),
])
def test_aqi_categories_follow_us_epa_bands(aqi, category):
    assert aqi_category(aqi) == category


def test_poor_air_starts_at_unhealthy_for_sensitive_groups():
    assert not is_poor(100)
    assert is_poor(101)
    assert not is_poor(None)


@pytest.mark.parametrize("names", [["Asthma"], ["bronchial asthma"], ["COPD"], ["दमा"]])
def test_breathing_conditions_are_found(names):
    assert has_breathing_condition(names)


def test_other_conditions_are_not_breathing_conditions():
    assert not has_breathing_condition(["Diabetes", "Migraine"])


def test_air_rule_needs_poor_air_condition_and_cough():
    assert poor_air_with_breathing_symptom(172, ["Asthma"], ["mild cough"])
    assert poor_air_with_breathing_symptom(172, ["Asthma"], ["thodi khansi hai"])
    assert not poor_air_with_breathing_symptom(40, ["Asthma"], ["mild cough"])
    assert not poor_air_with_breathing_symptom(172, [], ["mild cough"])
    assert not poor_air_with_breathing_symptom(172, ["Asthma"], ["I feel fine"])
    assert not poor_air_with_breathing_symptom(None, ["Asthma"], ["mild cough"])


def test_air_rule_raises_green_to_yellow():
    result = assess("mild cough", answers=ALL_NO, llm_level="green", poor_air_breathing=True)
    assert result.level == YELLOW
    assert "poor_air_breathing" in result.reasons


def test_air_rule_never_lowers_red():
    result = assess("I have chest pain", answers=ALL_NO, llm_level="green", poor_air_breathing=True)
    assert result.level == RED


def test_alert_only_for_poor_air_and_breathing_condition():
    assert air_alert(40, ["Asthma"], "Delhi") is None
    assert air_alert(172, ["Diabetes"], "Delhi") is None
    alert = air_alert(172, ["Asthma"], "Delhi")
    assert "Delhi" in alert and "172" in alert and "112" in alert


# ---- Open-Meteo handling ----

class FakeResponse:
    def __init__(self, data):
        self.data = data

    def raise_for_status(self):
        pass

    def json(self):
        return self.data


def fake_open_meteo(url, params, timeout):
    if "air-quality" in url:
        return FakeResponse({"current": {"us_aqi": 187, "pm2_5": 101.5}})
    return FakeResponse({"current": {"temperature_2m": 19.3, "relative_humidity_2m": 86,
                                     "weather_code": 3}})


def test_fetch_reads_open_meteo(monkeypatch):
    monkeypatch.setattr(environment.httpx, "get", fake_open_meteo)
    result = real_fetch_conditions("delhi")
    assert result == Conditions(temperature_c=19.3, humidity=86, weather="Cloudy",
                                us_aqi=187, pm2_5=101.5)


def test_fetch_sends_only_city_coordinates(monkeypatch):
    sent = []

    def spy(url, params, timeout):
        sent.append(params)
        return fake_open_meteo(url, params, timeout)

    monkeypatch.setattr(environment.httpx, "get", spy)
    real_fetch_conditions("mumbai")
    for params in sent:
        assert set(params) == {"latitude", "longitude", "current", "timezone"}


def test_fetch_is_cached(monkeypatch):
    calls = []

    def counting(url, params, timeout):
        calls.append(url)
        return fake_open_meteo(url, params, timeout)

    monkeypatch.setattr(environment.httpx, "get", counting)
    real_fetch_conditions("pune")
    real_fetch_conditions("pune")
    assert len(calls) == 2  # weather + air, once


def test_fetch_failure_gives_none(monkeypatch):
    def broken(url, params, timeout):
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(environment.httpx, "get", broken)
    assert real_fetch_conditions("delhi") is None


def test_fetch_unknown_city_gives_none():
    assert real_fetch_conditions("atlantis") is None


# ---- The route ----

@pytest.fixture
def user(client):
    sign_up(client)
    accept_consent(client, location=True)
    return client


def test_cities_list(client):
    cities = client.get("/environment/cities").json()
    assert {"key": "delhi", "name": "Delhi"} in cities


def test_without_location_consent_nothing_is_shown(client, weather):
    weather(40)
    sign_up(client)
    accept_consent(client, location=False)
    body = client.get("/environment").json()
    assert body["location_consent"] is False
    assert body["weather"] is None and body["air"] is None
    assert client.put("/environment/city", json={"city": "delhi"}).status_code == 403


def test_pick_city_and_see_weather(user, weather):
    weather(40)
    assert user.put("/environment/city", json={"city": "delhi"}).status_code == 200
    body = user.get("/environment").json()
    assert body["city"] == {"key": "delhi", "name": "Delhi"}
    assert body["weather"]["description"] == "Cloudy"
    assert body["air"] == {"us_aqi": 40, "category": "Good", "poor": False, "demo": False}
    assert body["alert"] is None


def test_unknown_city_is_refused(user):
    assert user.put("/environment/city", json={"city": "atlantis"}).status_code == 422


def test_weather_failure_shows_city_without_data(user, weather):
    weather(None)
    user.put("/environment/city", json={"city": "delhi"})
    body = user.get("/environment").json()
    assert body["city"]["key"] == "delhi"
    assert body["weather"] is None and body["air"] is None


def test_poor_air_with_asthma_shows_alert(user, weather):
    weather(172)
    user.put("/profile", json={"conditions": [{"name": "Asthma"}]})
    user.put("/environment/city", json={"city": "delhi"})
    assert "112" in user.get("/environment").json()["alert"]


def test_turning_location_off_forgets_the_city(user, weather):
    weather(40)
    user.put("/environment/city", json={"city": "delhi"})
    assert user.post("/consent/location", json={"granted": False}).status_code == 204
    body = user.get("/environment").json()
    assert body["location_consent"] is False and body["city"] is None
    user.post("/consent/location", json={"granted": True})
    assert user.get("/environment").json()["city"] is None  # must pick again


def test_demo_rahul_gets_fixed_demo_aqi_even_offline(client, weather):
    weather(None)
    client.post("/auth/demo-login", json={"demo_user": "rahul"})
    accept_consent(client, location=True)
    body = client.get("/environment").json()
    assert body["city"]["key"] == "delhi"
    assert body["air"] == {"us_aqi": 172, "category": "Unhealthy", "poor": True, "demo": True}
    assert body["alert"] is not None


def test_other_demo_users_get_real_air(client, weather):
    weather(40)
    client.post("/auth/demo-login", json={"demo_user": "aman"})
    accept_consent(client, location=True)
    assert client.get("/environment").json()["air"]["demo"] is False


# ---- The chat rule ----

@pytest.fixture
def claude_green_cough(monkeypatch):
    result = ai.ValidatedCheck(reply="Noted.", symptoms=["cough"], suggested_level="green")
    monkeypatch.setattr(ai, "claude_available", lambda: True)
    monkeypatch.setattr(ai, "ask_claude", lambda message, answers, profile: result)


def chat_level(client, message):
    body = client.post("/chat/check", json={"message": message, "answers": ALL_NO}).json()
    return body["result"]["level"]


def test_chat_poor_air_asthma_cough_is_yellow(user, weather, claude_green_cough):
    weather(172)
    user.put("/profile", json={"conditions": [{"name": "Asthma"}]})
    user.put("/environment/city", json={"city": "delhi"})
    assert chat_level(user, "mild cough") == "yellow"


def test_chat_good_air_asthma_cough_follows_claude(user, weather, claude_green_cough):
    weather(40)
    user.put("/profile", json={"conditions": [{"name": "Asthma"}]})
    user.put("/environment/city", json={"city": "delhi"})
    assert chat_level(user, "mild cough") == "green"


def test_chat_ignores_air_without_location_consent(client, weather, claude_green_cough):
    weather(172)
    sign_up(client)
    accept_consent(client, location=False)
    client.put("/profile", json={"conditions": [{"name": "Asthma"}]})
    assert chat_level(client, "mild cough") == "green"
