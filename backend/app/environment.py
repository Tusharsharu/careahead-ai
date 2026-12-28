"""Real weather and air quality from Open-Meteo (free, no API key).

Called only from the backend. We send only the city's coordinates, never
anything about the user. Results are kept for 30 minutes per city, so the
app stays fast and we do not call Open-Meteo too often.
"""

import logging
import time
from dataclasses import dataclass

import httpx

WEATHER_URL = "https://api.open-meteo.com/v1/forecast"
AIR_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
TIMEOUT_SECONDS = 5
CACHE_SECONDS = 30 * 60

log = logging.getLogger("uvicorn.error")

# key -> (name, latitude, longitude). A fixed list keeps location simple and private.
CITIES = {
    "delhi": ("Delhi", 28.61, 77.21),
    "mumbai": ("Mumbai", 19.08, 72.88),
    "bengaluru": ("Bengaluru", 12.97, 77.59),
    "kolkata": ("Kolkata", 22.57, 88.36),
    "chennai": ("Chennai", 13.08, 80.27),
    "hyderabad": ("Hyderabad", 17.39, 78.49),
    "pune": ("Pune", 18.52, 73.86),
    "jaipur": ("Jaipur", 26.91, 75.79),
    "lucknow": ("Lucknow", 26.85, 80.95),
    "ahmedabad": ("Ahmedabad", 23.02, 72.57),
}

# WMO weather codes used by Open-Meteo, grouped into plain words.
WEATHER_WORDS = (
    ({0}, "Clear sky"),
    ({1, 2}, "Partly cloudy"),
    ({3}, "Cloudy"),
    ({45, 48}, "Fog"),
    (set(range(51, 58)), "Drizzle"),
    (set(range(61, 68)) | {80, 81, 82}, "Rain"),
    (set(range(71, 78)) | {85, 86}, "Snow"),
    ({95, 96, 99}, "Thunderstorm"),
)


@dataclass
class Conditions:
    temperature_c: float
    humidity: int
    weather: str
    us_aqi: int
    pm2_5: float


_cache: dict[str, tuple[float, Conditions]] = {}


def weather_words(code: int) -> str:
    return next((words for codes, words in WEATHER_WORDS if code in codes), "Unknown")


def _get(url: str, lat: float, lon: float, fields: str) -> dict:
    response = httpx.get(
        url,
        params={"latitude": lat, "longitude": lon, "current": fields, "timezone": "Asia/Kolkata"},
        timeout=TIMEOUT_SECONDS,
    )
    response.raise_for_status()
    return response.json()["current"]


def fetch_conditions(city: str) -> Conditions | None:
    """Current weather and air quality for a city, or None if Open-Meteo fails."""
    if city not in CITIES:
        return None
    cached = _cache.get(city)
    if cached and time.monotonic() - cached[0] < CACHE_SECONDS:
        return cached[1]

    _, lat, lon = CITIES[city]
    try:
        weather = _get(WEATHER_URL, lat, lon, "temperature_2m,relative_humidity_2m,weather_code")
        air = _get(AIR_URL, lat, lon, "us_aqi,pm2_5")
        result = Conditions(
            temperature_c=round(float(weather["temperature_2m"]), 1),
            humidity=int(weather["relative_humidity_2m"]),
            weather=weather_words(int(weather["weather_code"])),
            us_aqi=int(air["us_aqi"]),
            pm2_5=round(float(air["pm2_5"]), 1),
        )
    except Exception as error:
        # Log only the kind of failure, never the city or anything about the user.
        status = getattr(getattr(error, "response", None), "status_code", None)
        log.warning("Open-Meteo request failed: %s %s", type(error).__name__, status or "")
        return None  # network error, bad reply or missing value: show "not available"

    _cache[city] = (time.monotonic(), result)
    return result
