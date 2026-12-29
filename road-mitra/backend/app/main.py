"""FastAPI application for Road Mitra: Simulation-Based Bus Tracking & Dynamic ETA Prediction."""
from contextlib import asynccontextmanager
from typing import Optional
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from . import FRONTEND_ORIGINS
from .database import BusModel, BusStop, RouteModel, SearchLog, SessionLocal, SimulationStateModel, TimetableEntry, get_db, init_db
from .geo import format_minutes_hhmm, haversine_km, parse_hhmm_to_minutes
from .schemas import BusCreate, BusUpdate, DelayConfigRequest, RouteCreate, SimulationControlRequest, StopCreate
from .seed import rebuild_timetable_for_bus, seed_database
from .simulation import sim_manager
from .vizag_routes import router as vizag_router
from .duvvada_routes import router as duvvada_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    await sim_manager.start_background_loop()
    yield
    await sim_manager.stop_background_loop()


app = FastAPI(
    title="Road Mitra — Simulation-Based Bus Tracking & Dynamic ETA API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(vizag_router)
app.include_router(duvvada_router)


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    return {
        "ok": True,
        "service": "Road Mitra API",
        "disclaimer": "SIMULATED BUS LOCATION – NOT ACTUAL GPS TRACKING",
        "data_mode": "SAMPLE_DEMO_DATA",
        "counts": {
            "stops": db.query(BusStop).count(),
            "routes": db.query(RouteModel).count(),
            "buses": db.query(BusModel).count(),
            "running_simulations": db.query(SimulationStateModel)
            .filter(SimulationStateModel.simulation_status == "RUNNING")
            .count(),
        },
        "max_random_delay_min": sim_manager.max_random_delay_min,
    }


# ── Stops ──────────────────────────────────────────────────────────────────────
@app.get("/api/stops")
def list_stops(db: Session = Depends(get_db)):
    stops = db.query(BusStop).order_by(BusStop.stop_name.asc()).all()
    return {
        "ok": True,
        "data": [
            {
                "stop_id": s.stop_id,
                "stop_name": s.stop_name,
                "latitude": s.latitude,
                "longitude": s.longitude,
                "town": s.town,
                "data_source": s.data_source,
            }
            for s in stops
        ],
    }


@app.get("/api/stops/nearby")
def nearby_stops(
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    radius_km: float = Query(60.0, ge=0.5, le=300.0),
    destination: Optional[str] = None,
    db: Session = Depends(get_db),
):
    stops = db.query(BusStop).all()
    routes = db.query(RouteModel).all()
    buses = db.query(BusModel).all()

    results = []
    dest_filter = destination.strip().lower() if destination else None

    for s in stops:
        dist = haversine_km(lat, lon, s.latitude, s.longitude)
        if dist > radius_km:
            continue

        serving_routes = [r for r in routes if s.stop_id in r.stop_sequence]
        if dest_filter:
            matching_routes = []
            for r in serving_routes:
                idx_s = r.stop_sequence.index(s.stop_id)
                downstream_ids = r.stop_sequence[idx_s + 1 :]
                downstream_names = [
                    (st.stop_name + " " + (st.town or "")).lower()
                    for st in stops
                    if st.stop_id in downstream_ids
                ]
                if any(dest_filter in n for n in downstream_names):
                    matching_routes.append(r)
            serving_routes = matching_routes
            if not serving_routes:
                continue

        upcoming_buses = []
        for r in serving_routes:
            for b in buses:
                if b.route_id != r.route_id:
                    continue
                snap = sim_manager.build_snapshot(db, b.bus_id)
                if not snap:
                    continue
                eta_row = next((e for e in snap["predicted_etas"] if e["stop_id"] == s.stop_id), None)
                upcoming_buses.append(
                    {
                        "bus_id": b.bus_id,
                        "bus_name": b.bus_name,
                        "bus_type": b.bus_type,
                        "route_name": r.route_name,
                        "scheduled_arrival": eta_row["scheduled_arrival"] if eta_row else b.departure_time,
                        "predicted_arrival": eta_row["predicted_arrival"] if eta_row else b.departure_time,
                        "delay_minutes": eta_row["delay_minutes"] if eta_row else 0.0,
                        "simulation_status": snap["simulation_status"],
                        "eta_type": eta_row["eta_type"] if eta_row else "SCHEDULED",
                    }
                )

        results.append(
            {
                "stop_id": s.stop_id,
                "stop_name": s.stop_name,
                "town": s.town,
                "latitude": s.latitude,
                "longitude": s.longitude,
                "distance_km": round(dist, 2),
                "routes": [{"route_id": r.route_id, "route_name": r.route_name} for r in serving_routes],
                "upcoming_buses": upcoming_buses[:5],
            }
        )

    results.sort(key=lambda x: x["distance_km"])
    return {"ok": True, "count": len(results), "data": results}


# ── Routes ─────────────────────────────────────────────────────────────────────
@app.get("/api/routes")
def list_routes(db: Session = Depends(get_db)):
    stops_map = {s.stop_id: s for s in db.query(BusStop).all()}
    routes = db.query(RouteModel).all()
    data = []
    for r in routes:
        stop_details = [
            {
                "stop_id": sid,
                "stop_name": stops_map[sid].stop_name if sid in stops_map else sid,
                "latitude": stops_map[sid].latitude if sid in stops_map else 0.0,
                "longitude": stops_map[sid].longitude if sid in stops_map else 0.0,
                "town": stops_map[sid].town if sid in stops_map else "",
            }
            for sid in r.stop_sequence
        ]
        data.append(
            {
                "route_id": r.route_id,
                "route_name": r.route_name,
                "stop_sequence": r.stop_sequence,
                "stops": stop_details,
                "distance_between_stops": r.distance_between_stops,
                "total_distance_km": round(sum(r.distance_between_stops), 2),
                "estimated_travel_time": r.estimated_travel_time,
                "total_duration_min": round(sum(r.estimated_travel_time), 1),
                "data_source": r.data_source,
            }
        )
    return {"ok": True, "data": data}


@app.get("/api/routes/{route_id}")
def get_route(route_id: str, db: Session = Depends(get_db)):
    res = list_routes(db)["data"]
    found = next((r for r in res if r["route_id"] == route_id), None)
    if not found:
        raise HTTPException(status_code=404, detail="Route not found")
    buses = [
        sim_manager.build_snapshot(db, b.bus_id)
        for b in db.query(BusModel).filter(BusModel.route_id == route_id).all()
    ]
    return {"ok": True, "data": {**found, "buses": [b for b in buses if b]}}


# ── Bus Search (supports intermediate stops!) & Alternatives ───────────────────
@app.get("/api/buses/search")
def search_buses(
    source: str = Query(..., min_length=1),
    destination: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
):
    src_q = source.strip().lower()
    dst_q = destination.strip().lower()
    all_stops = db.query(BusStop).all()
    stops_map = {s.stop_id: s for s in all_stops}

    def match_stop(sid: str, q: str) -> bool:
        st = stops_map.get(sid)
        if not st:
            return False
        return q in st.stop_name.lower() or q in (st.town or "").lower() or q == sid.lower()

    routes = db.query(RouteModel).all()
    buses = db.query(BusModel).all()
    matches = []

    for b in buses:
        route = next((r for r in routes if r.route_id == b.route_id), None)
        if not route:
            continue
        seq = route.stop_sequence
        src_idx = next((i for i, sid in enumerate(seq) if match_stop(sid, src_q)), None)
        dst_idx = next((i for i, sid in enumerate(seq) if match_stop(sid, dst_q)), None)
        if src_idx is None or dst_idx is None or src_idx >= dst_idx:
            continue

        snap = sim_manager.build_snapshot(db, b.bus_id)
        if not snap:
            continue

        board_eta = snap["predicted_etas"][src_idx]
        alight_eta = snap["predicted_etas"][dst_idx]
        seg_dist = round(sum(route.distance_between_stops[src_idx:dst_idx]), 2)
        dur = max(1, parse_hhmm_to_minutes(alight_eta["predicted_arrival"]) - parse_hhmm_to_minutes(board_eta["predicted_arrival"]))

        matches.append(
            {
                **snap,
                "boarding_stop": board_eta,
                "alighting_stop": alight_eta,
                "intermediate_stops": snap["predicted_etas"][src_idx : dst_idx + 1],
                "journey_distance_km": seg_dist,
                "journey_duration_min": dur,
            }
        )

    matches.sort(key=lambda m: parse_hhmm_to_minutes(m["boarding_stop"]["predicted_arrival"]))

    # Log passenger search for Admin Dashboard
    db.add(SearchLog(source=source.strip(), destination=destination.strip(), results_count=len(matches)))
    db.commit()

    return {
        "ok": True,
        "source": source,
        "destination": destination,
        "count": len(matches),
        "data_source": "SAMPLE_DEMO_DATA",
        "data": matches,
    }


@app.get("/api/buses")
def list_buses(db: Session = Depends(get_db)):
    buses = db.query(BusModel).all()
    snaps = [sim_manager.build_snapshot(db, b.bus_id) for b in buses]
    return {"ok": True, "data": [s for s in snaps if s]}


@app.get("/api/buses/{bus_id}")
def get_bus(bus_id: str, db: Session = Depends(get_db)):
    snap = sim_manager.build_snapshot(db, bus_id)
    if not snap:
        raise HTTPException(status_code=404, detail="Bus not found")
    return {"ok": True, "data": snap}


@app.get("/api/buses/{bus_id}/alternatives")
def get_alternative_buses(bus_id: str, db: Session = Depends(get_db)):
    target = sim_manager.build_snapshot(db, bus_id)
    if not target:
        raise HTTPException(status_code=404, detail="Bus not found")
    same_route_buses = (
        db.query(BusModel)
        .filter(BusModel.route_id == target["route_id"], BusModel.bus_id != bus_id)
        .all()
    )
    alts = []
    for b in same_route_buses:
        snap = sim_manager.build_snapshot(db, b.bus_id)
        if not snap:
            continue
        alts.append(
            {
                "bus_id": snap["bus_id"],
                "bus_name": snap["bus_name"],
                "bus_type": snap["bus_type"],
                "route_name": snap["route_name"],
                "departure_time": snap["departure_time"],
                "estimated_arrival": snap["predicted_etas"][-1]["predicted_arrival"] if snap["predicted_etas"] else snap["departure_time"],
                "delay_minutes": snap["delay_minutes"],
                "transfers": 0,
                "simulation_status": snap["simulation_status"],
                "data_source": "SAMPLE_DEMO_DATA",
            }
        )
    alts.sort(key=lambda a: a["delay_minutes"])
    return {"ok": True, "for_bus_id": bus_id, "data": alts}


# ── Simulation Engine Endpoints ────────────────────────────────────────────────
@app.get("/api/simulations")
def list_simulations(db: Session = Depends(get_db)):
    buses = db.query(BusModel).all()
    return {"ok": True, "data": [sim_manager.build_snapshot(db, b.bus_id) for b in buses if sim_manager.build_snapshot(db, b.bus_id)]}


@app.post("/api/simulations/{bus_id}/control")
def control_simulation(bus_id: str, req: SimulationControlRequest, db: Session = Depends(get_db)):
    snap = sim_manager.control(
        db=db,
        bus_id=bus_id,
        action=req.action,
        speed_multiplier=req.speed_multiplier,
        traffic_mode=req.traffic_mode,
        inject_delay_minutes=req.inject_delay_minutes,
    )
    if not snap:
        raise HTTPException(status_code=404, detail="Bus not found")
    return {"ok": True, "data": snap}


# ── Notifications ──────────────────────────────────────────────────────────────
@app.get("/api/notifications")
def get_notifications():
    items = sim_manager.get_notifications()
    unread = sum(1 for n in items if not n["read"])
    return {"ok": True, "unread_count": unread, "data": items}


@app.post("/api/notifications/read-all")
def read_all_notifications():
    sim_manager.mark_all_read()
    return {"ok": True}


# ── Admin Endpoints ────────────────────────────────────────────────────────────
@app.post("/api/admin/stops")
def admin_add_stop(req: StopCreate, db: Session = Depends(get_db)):
    if db.query(BusStop).filter(BusStop.stop_id == req.stop_id).first():
        raise HTTPException(status_code=409, detail="Stop ID already exists")
    stop = BusStop(**req.model_dump(), data_source="ADMIN_ADDED")
    db.add(stop)
    db.commit()
    return {"ok": True, "data": req.model_dump()}


@app.post("/api/admin/routes")
def admin_add_route(req: RouteCreate, db: Session = Depends(get_db)):
    if db.query(RouteModel).filter(RouteModel.route_id == req.route_id).first():
        raise HTTPException(status_code=409, detail="Route ID already exists")
    if len(req.estimated_travel_time) != len(req.stop_sequence) - 1:
        raise HTTPException(status_code=400, detail="estimated_travel_time length must equal len(stop_sequence) - 1")
    stops_map = {s.stop_id: s for s in db.query(BusStop).all()}
    for sid in req.stop_sequence:
        if sid not in stops_map:
            raise HTTPException(status_code=400, detail=f"Unknown stop_id: {sid}")
    dists = [
        round(haversine_km(stops_map[req.stop_sequence[i]].latitude, stops_map[req.stop_sequence[i]].longitude,
                           stops_map[req.stop_sequence[i + 1]].latitude, stops_map[req.stop_sequence[i + 1]].longitude), 2)
        for i in range(len(req.stop_sequence) - 1)
    ]
    r = RouteModel(
        route_id=req.route_id,
        route_name=req.route_name,
        stop_sequence=req.stop_sequence,
        distance_between_stops=dists,
        estimated_travel_time=req.estimated_travel_time,
        data_source="ADMIN_ADDED",
    )
    db.add(r)
    db.commit()
    return {"ok": True, "data": req.model_dump()}


@app.post("/api/admin/buses")
def admin_add_bus(req: BusCreate, db: Session = Depends(get_db)):
    if db.query(BusModel).filter(BusModel.bus_id == req.bus_id).first():
        raise HTTPException(status_code=409, detail="Bus ID already exists")
    route = db.query(RouteModel).filter(RouteModel.route_id == req.route_id).first()
    if not route:
        raise HTTPException(status_code=404, detail="Route not found")
    bus = BusModel(
        bus_id=req.bus_id,
        bus_name=req.bus_name,
        bus_type=req.bus_type,
        route_id=req.route_id,
        start_stop=route.stop_sequence[0],
        destination_stop=route.stop_sequence[-1],
        departure_time=req.departure_time,
        avg_speed_kmh=req.avg_speed_kmh,
        stop_wait_minutes=req.stop_wait_minutes,
        status="SCHEDULED",
        data_source="ADMIN_ADDED",
    )
    db.add(bus)
    db.flush()
    rebuild_timetable_for_bus(db, bus, route)
    origin = db.query(BusStop).filter(BusStop.stop_id == route.stop_sequence[0]).first()
    db.add(
        SimulationStateModel(
            simulation_id=f"SIM-{bus.bus_id}",
            bus_id=bus.bus_id,
            current_stop_index=0,
            segment_progress=0.0,
            simulated_lat=origin.latitude if origin else 16.71,
            simulated_lon=origin.longitude if origin else 81.09,
            simulation_time_min=float(parse_hhmm_to_minutes(bus.departure_time)),
            delay_minutes=0.0,
            speed_multiplier=12.0,
            traffic_mode="NORMAL",
            simulation_status="IDLE",
        )
    )
    db.commit()
    return {"ok": True, "data": sim_manager.build_snapshot(db, bus.bus_id)}


@app.put("/api/admin/buses/{bus_id}")
def admin_update_bus(bus_id: str, req: BusUpdate, db: Session = Depends(get_db)):
    bus = db.query(BusModel).filter(BusModel.bus_id == bus_id).first()
    if not bus:
        raise HTTPException(status_code=404, detail="Bus not found")
    route = db.query(RouteModel).filter(RouteModel.route_id == bus.route_id).first()
    if req.bus_name is not None:
        bus.bus_name = req.bus_name
    if req.bus_type is not None:
        bus.bus_type = req.bus_type
    if req.departure_time is not None:
        bus.departure_time = req.departure_time
    if req.avg_speed_kmh is not None:
        bus.avg_speed_kmh = req.avg_speed_kmh
    if req.stop_wait_minutes is not None:
        bus.stop_wait_minutes = req.stop_wait_minutes
    if route:
        rebuild_timetable_for_bus(db, bus, route)
    db.commit()
    return {"ok": True, "data": sim_manager.build_snapshot(db, bus_id)}


@app.post("/api/admin/delay-config")
def admin_delay_config(req: DelayConfigRequest):
    sim_manager.max_random_delay_min = req.max_random_delay_min
    return {"ok": True, "max_random_delay_min": sim_manager.max_random_delay_min}


@app.get("/api/admin/searches")
def admin_search_logs(db: Session = Depends(get_db)):
    logs = db.query(SearchLog).order_by(SearchLog.created_at.desc()).limit(30).all()
    return {
        "ok": True,
        "data": [
            {
                "id": l.id,
                "source": l.source,
                "destination": l.destination,
                "results_count": l.results_count,
                "created_at": l.created_at.isoformat() + "Z",
            }
            for l in logs
        ],
    }
