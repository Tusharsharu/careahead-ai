"""Air quality rules. Not yet clinically reviewed (see docs/SAFETY_RULES.md).

We turn the PM2.5 reading from OpenWeatherMap into a US AQI with the US EPA
formula and breakpoints, then use the US EPA AQI categories. The rule here can
only raise the level, never lower it.
"""

import math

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

# US EPA PM2.5 breakpoints, updated in 2024 (EPA fact sheet "Final Updates to
# the Air Quality Index for Particulate Matter", Feb 2024):
# (lowest µg/m³, highest µg/m³, lowest AQI, highest AQI)
PM25_BREAKPOINTS = (
    (0.0, 9.0, 0, 50),
    (9.1, 35.4, 51, 100),
    (35.5, 55.4, 101, 150),
    (55.5, 125.4, 151, 200),
    (125.5, 225.4, 201, 300),
)
# Above 225.4 µg/m³ the EPA category is Hazardous (AQI 301 and up). We did not
# verify the top breakpoint, so we report 301, the start of Hazardous.
HAZARDOUS_AQI = 301


def pm25_to_us_aqi(pm2_5: float) -> int:
    """US EPA formula: truncate to 1 decimal, find the band, scale, round."""
    c = math.floor(round(pm2_5 * 10, 6)) / 10
    for c_lo, c_hi, i_lo, i_hi in PM25_BREAKPOINTS:
        if c <= c_hi:
            return math.floor((i_hi - i_lo) / (c_hi - c_lo) * (c - c_lo) + i_lo + 0.5)
    return HAZARDOUS_AQI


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
