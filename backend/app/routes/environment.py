"""Weather and air quality for the user's city (needs location consent)."""

from dataclasses import dataclass

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app import environment
from app.consent import consent_status, user_with_consent
from app.db import get_db
from app.models import User, UserLocation
from app.safety.air import air_alert, aqi_category, is_poor
from app.seed import DEMO_AQI, demo_key

router = APIRouter(prefix="/environment", tags=["environment"])


class City(BaseModel):
    key: str
    name: str


class Weather(BaseModel):
    temperature_c: float
    humidity: int
    description: str


class Air(BaseModel):
    us_aqi: int
    category: str
    poor: bool
    demo: bool  # True for the fixed demo value, shown with a "Demo" label


class EnvironmentOut(BaseModel):
    location_consent: bool
    city: City | None
    weather: Weather | None
    air: Air | None
    alert: str | None  # fixed text from our air-quality rule


class CityIn(BaseModel):
    city: str


@dataclass
class Current:
    city: City
    weather: Weather | None
    air: Air | None


def current_conditions(db: Session, user: User) -> Current | None:
    """Weather and air for the user's city. None without location consent or a city."""
    if not consent_status(db, user)["location"] or user.location is None:
        return None
    key = user.location.city
    if key not in environment.CITIES:
        return None

    found = environment.fetch_conditions(key)
    weather = air = None
    if found:
        weather = Weather(
            temperature_c=found.temperature_c, humidity=found.humidity, description=found.weather
        )
        air = Air(us_aqi=found.us_aqi, category=aqi_category(found.us_aqi),
                  poor=is_poor(found.us_aqi), demo=False)

    demo_aqi = DEMO_AQI.get(demo_key(user) or "")
    if demo_aqi is not None:
        air = Air(us_aqi=demo_aqi, category=aqi_category(demo_aqi), poor=is_poor(demo_aqi), demo=True)

    return Current(City(key=key, name=environment.CITIES[key][0]), weather, air)


@router.get("/cities", response_model=list[City])
def cities() -> list[City]:
    return [City(key=key, name=name) for key, (name, _, _) in environment.CITIES.items()]


@router.get("", response_model=EnvironmentOut)
def get_environment(
    user: User = Depends(user_with_consent), db: Session = Depends(get_db)
) -> EnvironmentOut:
    allowed = consent_status(db, user)["location"]
    current = current_conditions(db, user)
    if current is None:
        return EnvironmentOut(location_consent=allowed, city=None, weather=None, air=None, alert=None)

    conditions = [c.name for c in user.conditions]
    alert = air_alert(current.air.us_aqi, conditions, current.city.name) if current.air else None
    return EnvironmentOut(
        location_consent=True, city=current.city, weather=current.weather,
        air=current.air, alert=alert,
    )


@router.put("/city", response_model=City)
def set_city(
    body: CityIn, user: User = Depends(user_with_consent), db: Session = Depends(get_db)
) -> City:
    if not consent_status(db, user)["location"]:
        raise HTTPException(status_code=403, detail="Please allow location use first")
    if body.city not in environment.CITIES:
        raise HTTPException(status_code=422, detail="Please pick a city from the list")
    if user.location is None:
        user.location = UserLocation(city=body.city)
    else:
        user.location.city = body.city
    db.commit()
    return City(key=body.city, name=environment.CITIES[body.city][0])
