# User Dashboard (React)

Tenant-aware observability dashboard for MicroShield events and metrics.

## Run (Dev)

1. Copy `.env.example` to `.env`
2. Install dependencies:
	- `npm install`
3. Start React app:
	- `npm run dev`
4. Open:
	- `http://127.0.0.1:5174`

## Environment

- `VITE_OBSERVABILITY_BASE_URL` (default: `http://127.0.0.1:3012`)
- `VITE_DEFAULT_TENANT_ID` (default tenant filter)
- `VITE_DEFAULT_USER_ID` (default user header)

## Backend Endpoints Required

- `GET /observability/events`
- `GET /observability/metrics`

## Production Build

- `npm run build`
- `npm run preview`

Vite dev server proxies frontend `/api/...` calls to the observability backend.

## Required Servers For Live Demo

To see attacks from the vulnerable app in this dashboard, run these services:

1. Vulnerable app (port 4100)
2. Observability API (`microshield-npm/testapp.js`) on port 3012

Important: start `testapp.js` with `TELEMETRY_DB` pointing to the vulnerable app DB:

- `c:/Users/mayan/microshield-ai-engine/demo-vulnerable-app/data/microshield_events.sqlite`
