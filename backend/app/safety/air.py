"""Air quality rules. Not yet clinically reviewed (see docs/SAFETY_RULES.md).

The AQI bands are the US EPA AQI categories, because Open-Meteo gives the
US AQI. The rule here can only raise the level, never lower it.
"""

from app.safety.red_flags import normalise, phrase_matches

# (highest AQI in the band, category name), from the US EPA AQI table.
AQI_BANDS = (
    (50, "Good"),
    (100, "Moderate"),
    (150, "Unhealthy for sensitive groups"),
    (200, "Unhealthy"),
    (300, "Very unhealthy"),
)
TOP_BAND = "Hazardous"

# From "Unhealthy for sensitive groups" up. People with asthma are a sensitive group.
POOR_AQI_FROM = 101

# Long-term conditions where poor air matters, as the user may type them.
BREATHING_CONDITIONS = ("asthma", "copd", "दमा", "अस्थमा")

# Symptoms that, with poor air and such a condition, mean "talk to a doctor soon".
BREATHING_SYMPTOMS = ("cough", "wheez", "khansi", "khasi", "खांसी", "खाँसी")

_CONDITIONS = [normalise(p) for p in BREATHING_CONDITIONS]
_SYMPTOMS = [normalise(p) for p in BREATHING_SYMPTOMS]


def aqi_category(aqi: int) -> str:
    for highest, name in AQI_BANDS:
        if aqi <= highest:
            return name
    return TOP_BAND


def is_poor(aqi: int | None) -> bool:
    return aqi is not None and aqi >= POOR_AQI_FROM


def _any_match(texts: list[str], phrases: list[list[str]]) -> bool:
    return any(phrase_matches(normalise(t), p) for t in texts for p in phrases)


def has_breathing_condition(conditions: list[str]) -> bool:
    return _any_match(conditions, _CONDITIONS)


def poor_air_with_breathing_symptom(
    aqi: int | None, conditions: list[str], texts: list[str]
) -> bool:
    """Poor air + asthma/COPD in the profile + a cough-type symptom: at least yellow.

    `texts` is the user's message and the extracted symptoms.
    """
    return is_poor(aqi) and has_breathing_condition(conditions) and _any_match(texts, _SYMPTOMS)


def air_alert(aqi: int | None, conditions: list[str], city_name: str) -> str | None:
    """A fixed alert for poor air and a breathing condition. Based on US EPA AQI guidance."""
    if not is_poor(aqi) or not has_breathing_condition(conditions):
        return None
    return (
        f"Air quality in {city_name} is \"{aqi_category(aqi)}\" today (US AQI {aqi}). Your profile "
        "lists a breathing condition, and the US EPA counts people with lung conditions such as "
        "asthma as more sensitive to poor air. Consider spending less time doing heavy activity "
        "outdoors, and follow any plan your doctor has given you. If you have trouble breathing, "
        "call 112."
    )
