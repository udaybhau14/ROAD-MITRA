# APSRTC Smart Transit — AI-Powered Public Transport Information & Voice Assistant

A full-stack public transport platform combining APSRTC GTFS static schedules, GTFS-Realtime live vehicle positions, Leaflet + OpenStreetMap tracking, and a **multilingual English & Telugu AI Voice Assistant** strictly grounded in real backend APIs.

> **Data Integrity Guarantee:** This platform never fabricates bus timings, operational statistics, or simulated GPS positions labeled as live. When a feed or dataset is unavailable, the UI clearly shows `UNAVAILABLE` / `SCHEDULED` / `LAST KNOWN` freshness indicators.

---

## Ordered Execution Sequence

1. **Workspace & Data Source Audit** — Inspected existing workspace prototypes (`api.py`, `api (1).py`, `voice_agent.py` — preserved untouched) and verified the open APSRTC dataset at [`reclaimchennai/apsrtc`](https://github.com/reclaimchennai/apsrtc).
2. **Project Architecture & Monorepo Setup** — Separated `frontend/` (React 19 + Vite + TypeScript + Tailwind v4) and `backend/` (Node.js + Express + TypeScript + Socket.IO + Prisma).
3. **Database Schema & GTFS Static Pipeline** — Defined PostgreSQL + Prisma models (`stops`, `routes`, `services`, `calendars`, `calendar_dates`, `trips`, `stop_times`, `vehicles`, `vehicle_positions`, `trip_updates`, `users`, `favourite_routes`) with GTFS past-`24:00` time support and idempotent batch importing.
4. **Journey Planner, Timetable & Next-Bus APIs** — Origin-before-destination stop sequence verification, operating date checks, real-time delay merging, intermediate stop timelines, and filters.
5. **GTFS-Realtime Integration & Live Tracking** — Provider adapter for `maps.reclaim.city/apsrtc/rt/` (JSON & Protocol Buffers) with freshness checks and WebSocket broadcasts via Socket.IO.
6. **Multilingual AI Voice Assistant Backend** — Tool-calling agent (`searchRoutes`, `findAvailableBuses`, `getNextBus`, `getBusLocation`, `getBusETA`, `getUpcomingStops`, `getNearbyStops`) supporting **English (`en-IN`)** and **Telugu (`te-IN`)** with OpenAI integration and a transparent deterministic NLU fallback when no API key is configured.
7. **Frontend Pages, Leaflet Map & Voice UI** — Home, Journey Planner, Live Bus Tracking (full-screen OpenStreetMap), Bus Timetable, Nearby Bus Stops, dedicated AI Voice Assistant page, Floating Voice Drawer, and About/Help.
8. **Testing, Verification & Documentation** — Automated Vitest suite for GTFS time parsing, journey ordering, aliases, Telugu extraction, and grounded voice responses.

---

## Data Source Investigation (`reclaimchennai/apsrtc`)

- **Repository:** https://github.com/reclaimchennai/apsrtc
- **Static GTFS Zip:** `https://github.com/reclaimchennai/apsrtc/raw/main/data/apsrtc-gtfs.zip`
  - Contains ~5,095 routes, 11,156 stops, 54,812 trips, 615,001 stop times, and 11,631 shapes.
- **GTFS-Realtime Feeds:**
  - Vehicle Positions: `https://maps.reclaim.city/apsrtc/rt/vehicle_positions.json` (and `.pb`)
  - Trip Updates: `https://maps.reclaim.city/apsrtc/rt/trip_updates.json` (and `.pb`)
  - Status: `https://maps.reclaim.city/apsrtc/rt/status.json`
- **License Note:** No explicit open license is stated by the source repository. Official APSRTC information remains at https://www.apsrtc.ap.gov.in/ and https://www.apsrtconline.in/.
- **Data Cleanup Applied in Parser:** Preserves past-midnight times (`>= 24:00:00`), normalizes departures earlier than arrivals, and marks backward intermediate running times with `timepoint = 0`.

---

## Quick Start

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Files
Copy `.env.example` to `.env` inside both `backend/` and `frontend/`:
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```
Add `OPENAI_API_KEY` in `backend/.env` to enable OpenAI tool-calling mode. Without it, the assistant transparently operates in **Grounded Transit Engine** mode (deterministic English & Telugu NLU calling the exact same verified backend APIs).

### 3. Fetch & Load Real APSRTC GTFS Data
```bash
# Downloads data/apsrtc-gtfs.zip from reclaimchennai/apsrtc
npm run gtfs:fetch

# Optional: start PostgreSQL and import GTFS into Prisma DB
docker compose up -d postgres
npm --prefix backend run prisma:push
npm run gtfs:import
```
> If PostgreSQL is not running, the backend automatically reads the real local `backend/data/apsrtc-gtfs.zip` archive into an indexed in-memory store and reports `dataset.mode: "gtfs-memory"` in `/api/health`.

### 4. Run Backend & Frontend
```bash
npm run dev:backend   # http://localhost:4000
npm run dev:frontend  # http://localhost:5173
```

### 5. Run Tests & Production Builds
```bash
npm test
npm run build
```

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Dataset mode, real counts, GTFS-RT status, OpenAI status |
| `GET` | `/api/stops` | Paginated GTFS stops |
| `GET` | `/api/stops/search?q=` | Autocomplete with Telugu names, aliases, fuzzy matching |
| `GET` | `/api/stops/nearby?lat=&lon=&radiusKm=` | Nearby stops with upcoming departures |
| `GET` | `/api/routes` | Browse/filter GTFS routes by search or bus category |
| `GET` | `/api/routes/:id` | Route details, ordered stops, and polyline shape |
| `GET` | `/api/journeys/search` | Search trips serving origin before destination on a date |
| `GET` | `/api/buses/next` | Next available upcoming departures with countdowns |
| `GET` | `/api/buses/:id` | Bus/trip details, stops, polyline, live vehicle |
| `GET` | `/api/buses/:id/location` | Current or last-known GPS position |
| `GET` | `/api/buses/:id/eta` | ETA and delay status |
| `GET` | `/api/buses/:id/stops` | Ordered intermediate stops |
| `GET` | `/api/tracking/vehicles` | Live GTFS-RT vehicle snapshot + feed status |
| `GET` | `/api/assistant/health` | AI assistant mode, supported languages, registered tools |
| `POST` | `/api/assistant/chat` | Text chat with verified tool-calling (EN / TE) |
| `POST` | `/api/assistant/voice` | Voice transcript endpoint returning TTS-ready response |

---

## Multilingual AI Voice Assistant Flow

```text
Microphone (Web Speech API en-IN / te-IN) or Text Input
  → Language Detection (English / Telugu Unicode)
  → Intent & Station Extraction (with Telugu city map & APSRTC aliases)
  → Backend Tool Call (searchRoutes / findAvailableBuses / getNextBus /
                       getBusLocation / getBusETA / getUpcomingStops / getNearbyStops)
  → Grounded Concise Response (OpenAI tool-calling or deterministic fallback)
  → Browser SpeechSynthesis Playback (en-IN / te-IN) + Stop Button
```

Example Telugu prompt:
> `విజయవాడ నుండి గుంటూరుకు తదుపరి బస్సు ఎప్పుడు ఉంది?`

Example English prompt:
> `When is the next bus from Vijayawada to Guntur?`
