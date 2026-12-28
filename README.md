# CareAhead AI

A personal healthcare companion, built as a hackathon prototype. It runs as a mobile app (PWA) on a phone.

**The AI talks. The rules decide. The doctor approves.**

- Safety rules are plain Python code, not AI prompts. They decide the green, yellow or red result, and the AI can never lower it.
- Red flags (in English, Hindi and Hinglish) skip the AI and show the emergency number, 112.
- The app does not diagnose, prescribe or recommend medicines.
- Every rule is listed in [docs/SAFETY_RULES.md](docs/SAFETY_RULES.md). None has been clinically reviewed yet.

## What is real and what is a demo

| Real | Demo (labelled "Demo" in the app) |
|---|---|
| Health profile, chat check, safety rules, weather and air quality, follow-ups, voice input | Fitness band data, doctor review, medicine refill |

All demo users and health data are fictional. No real doctors, prescriptions or deliveries are involved.

## How it is built

- `frontend/`: Next.js, TypeScript, Tailwind CSS. The browser calls `/api/...`, and the Next.js server forwards it to the backend.
- `backend/`: Python, FastAPI, SQLAlchemy, pytest.
- Database: PostgreSQL on Neon.
- Weather and air quality: OpenWeatherMap (free plan), called from the backend. The US AQI is worked out from PM2.5 with the US EPA formula.
- AI replies: the Claude API, called from the backend. Without an API key, the app uses fixed demo replies.

## Run it locally

Backend (Python 3.12):

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # then fill in DATABASE_URL and OPENWEATHER_API_KEY
uvicorn app.main:app --reload
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000.

Tests: `cd backend && python -m pytest`.

## Deployment

- Backend on Render, from [render.yaml](render.yaml). Set `DATABASE_URL` and `OPENWEATHER_API_KEY` in the Render dashboard. `ANTHROPIC_API_KEY` is optional.
- Frontend on Vercel, with Root Directory `frontend`. Set `BACKEND_URL` to the Render URL.

Secrets live only in environment settings and `.env` files, never in the code.
