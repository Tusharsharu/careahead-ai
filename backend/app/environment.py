"""Real weather and air quality from OpenWeatherMap (free plan, own API key).

Called only from the backend. We send only the city's coordinates and our API
key, never anything about the user. Results are kept for 30 minutes per city,
so the app stays fast and we stay far below the free plan's limits.

We moved from Open-Meteo because its free API limits each server address, and
cloud servers share their address with many other apps.
"""

import logging
import time
from dataclasses import dataclass

import httpx

from app.config import get_openweather_api_key
from app.safety.air import pm25_to_us_aqi

WEATHER_URL = "https://api.openweathermap.org/data/2.5/weather"
AIR_URL = "https://api.openweathermap.org/data/2.5/air_pollution"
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

# OpenWeatherMap condition ids (https://openweathermap.org/weather-conditions).
CLOUD_WORDS = {800: "Clear sky", 801: "Partly cloudy", 802: "Partly cloudy",
               803: "Cloudy", 804: "Cloudy"}
GROUP_WORDS = {2: "Thunderstorm", 3: "Drizzle", 5: "Rain", 6: "Snow"}
ATMOSPHERE_WORDS = {701: "Mist", 711: "Smoke", 721: "Haze", 731: "Dust", 741: "Fog",
                    751: "Sand", 761: "Dust", 762: "Volcanic ash", 771: "Squalls",
                    781: "Tornado"}


@dataclass
class Conditions:
    temperature_c: float
    humidity: int
    weather: str
    us_aqi: int
    pm2_5: float


_cache: dict[str, tuple[float, Conditions]] = {}


def weather_words(code: int) -> str:
    return (CLOUD_WORDS.get(code) or ATMOSPHERE_WORDS.get(code)
            or GROUP_WORDS.get(code // 100) or "Unknown")


def _get(url: str, params: dict) -> dict:
    response = httpx.get(url, params=params, timeout=TIMEOUT_SECONDS)
    response.raise_for_status()
    return response.json()


def fetch_conditions(city: str) -> Conditions | None:
    """Current weather and air quality for a city, or None if OpenWeatherMap fails."""
    if city not in CITIES:
        return None
    cached = _cache.get(city)
    if cached and time.monotonic() - cached[0] < CACHE_SECONDS:
        return cached[1]

    api_key = get_openweather_api_key()
    if not api_key:
        log.warning("OPENWEATHER_API_KEY is not set, so weather is not available")
        return None

    _, lat, lon = CITIES[city]
    place = {"lat": lat, "lon": lon, "appid": api_key}
    try:
        weather = _get(WEATHER_URL, {**place, "units": "metric"})
        air = _get(AIR_URL, place)
        pm2_5 = float(air["list"][0]["components"]["pm2_5"])
        result = Conditions(
            temperature_c=round(float(weather["main"]["temp"]), 1),
            humidity=int(weather["main"]["humidity"]),
            weather=weather_words(int(weather["weather"][0]["id"])),
            us_aqi=pm25_to_us_aqi(pm2_5),  # from the raw value, as the EPA rule says
            pm2_5=round(pm2_5, 1),
        )
    except Exception as error:
        # Log only the kind of failure, never the city or anything about the user.
        status = getattr(getattr(error, "response", None), "status_code", None)
        log.warning("Weather request failed: %s %s", type(error).__name__, status or "")
        return None  # network error, bad reply or missing value: show "not available"

    _cache[city] = (time.monotonic(), result)
    return result
