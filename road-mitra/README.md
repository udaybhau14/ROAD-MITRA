# Road Mitra — Simulation-Based Intelligent Bus Tracking & Dynamic ETA Prediction System

A complete BTech final-year project implementing a **GPS-hardware-independent bus movement simulation and dynamic ETA prediction engine**.

> **Transparency Notice:** Every simulated bus location and sample timetable is clearly marked `SIMULATED BUS LOCATION – NOT ACTUAL GPS TRACKING`. Passenger browser GPS is used solely to locate the passenger and find nearby stops.

---

## Architecture

- **Frontend (`frontend/`):** React 19, TypeScript, Tailwind CSS v4, Leaflet + OpenStreetMap, Lucide Icons (Port `5174`)
- **Backend (`backend/`):** Python 3, FastAPI, SQLAlchemy (SQLite local default, Firestore-compatible schema), NumPy Dynamic ETA Prediction Engine (Port `8001`)

### Demo Dataset (`backend/app/seed.py`)
- **12 stops** including **Eluru → Denduluru → Taripalli Gudimala → Gopannapalem → Nuzvid**, plus Vijayawada–Eluru and Vijayawada–Guntur corridors
- **3 routes** (`RM-R1`, `RM-R2`, `RM-R3`)
- **6 sample buses** (`RM-BUS-101`..`RM-BUS-302`)

---

## Running Locally

### 1. Backend (FastAPI on port `8001`)
```powershell
cd road-mitra\backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8001
```
API docs: http://localhost:8001/docs

### 2. Frontend (Vite on port `5174`)
```powershell
cd road-mitra\frontend
npm install
npm run dev
```
Open: http://localhost:5174

### 3. Tests
```powershell
cd road-mitra\backend
python -c "from tests.test_simulation_eta import *; test_eluru_nuzvid_dynamic_eta_with_delay(); test_interpolation_and_time_helpers(); print('PASSED')"
```
