"""CareAhead AI backend."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.db import check_database

app = FastAPI(title="CareAhead AI API")

# The frontend normally calls us through its own /api proxy, so CORS is only
# needed if a browser calls the API directly during local development.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    """API status and database status, reported separately."""
    return {"api": "ok", "database": check_database()}
