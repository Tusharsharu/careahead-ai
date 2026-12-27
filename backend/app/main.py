"""CareAhead AI backend."""

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.db import check_database
from app.routes import auth, band, chat, check_ins, consent, doctor, environment, medicine, profile

app = FastAPI(title="CareAhead AI API")

# The frontend normally calls us through its own /api proxy, so CORS is only
# needed if a browser calls the API directly during local development.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["*"],
    allow_credentials=True,
)

app.include_router(auth.router)
app.include_router(consent.router)
app.include_router(profile.router)
app.include_router(chat.router)
app.include_router(environment.router)
app.include_router(band.router)
app.include_router(check_ins.router)
app.include_router(doctor.router)
app.include_router(medicine.router)


@app.exception_handler(SQLAlchemyError)
def database_error(request: Request, exc: SQLAlchemyError) -> JSONResponse:
    # Do not log the error: it can contain health data or the connection string.
    return JSONResponse(status_code=503, content={"detail": "Database not available"})


@app.get("/health")
def health() -> dict:
    """API status and database status, reported separately."""
    return {"api": "ok", "database": check_database()}
