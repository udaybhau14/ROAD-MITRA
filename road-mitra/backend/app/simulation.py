"""Simulation-Based Live Bus Movement Engine for Road Mitra.

Progressively moves buses along route segments, simulates stop waiting times
and traffic delays, recalculates dynamic ETAs, and generates in-app notifications.
All outputs are strictly labeled as SIMULATED — NOT ACTUAL GPS TRACKING.
"""
import asyncio
import random
from datetime import datetime
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from .database import BusModel, BusStop, RouteModel, SessionLocal, SimulationStateModel, TimetableEntry
from .eta_engine import DynamicETAPredictor, TRAFFIC_FACTORS
from .geo import calculate_bearing, format_minutes_hhmm, interpolate_point, parse_hhmm_to_minutes


class SimulationManager:
    """Manages active bus simulations and passenger notifications in-process."""

    def __init__(self) -> None:
        self.predictor = DynamicETAPredictor()
        self.notifications: List[Dict[str, Any]] = []
        self._task: Optional[asyncio.Task] = None
        self._last_alert_keys: set[str] = set()
        self.max_random_delay_min: float = 4.0

    def push_notification(
        self, kind: str, title: str, message: str, bus_id: Optional[str] = None
    ) -> None:
        item = {
            "id": f"notif-{len(self.notifications) + 1}-{int(datetime.utcnow().timestamp())}",
            "kind": kind,  # ARRIVING_SOON | DELAYED | ETA_UPDATED | UPCOMING_STOP | ALTERNATIVE
            "title": title,
            "message": message,
            "bus_id": bus_id,
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "read": False,
        }
        self.notifications.insert(0, item)
        if len(self.notifications) > 40:
            self.notifications = self.notifications[:40]

    def get_notifications(self) -> List[Dict[str, Any]]:
        return self.notifications

    def mark_all_read(self) -> None:
        for n in self.notifications:
            n["read"] = True

    def _load_bus_context(self, db: Session, bus_id: str):
        bus = db.query(BusModel).filter(BusModel.bus_id == bus_id).first()
        if not bus:
            return None, None, [], None
        route = db.query(RouteModel).filter(RouteModel.route_id == bus.route_id).first()
        if not route:
            return bus, None, [], None
        entries = (
            db.query(TimetableEntry)
            .filter(TimetableEntry.bus_id == bus_id)
            .order_by(TimetableEntry.stop_sequence_index.asc())
            .all()
        )
        stops_map = {
            s.stop_id: s
            for s in db.query(BusStop).filter(BusStop.stop_id.in_(route.stop_sequence)).all()
        }
        stops_info = []
        for e in entries:
            s = stops_map.get(e.stop_id)
            if not s:
                continue
            stops_info.append(
                {
                    "stop_id": s.stop_id,
                    "stop_name": s.stop_name,
                    "latitude": s.latitude,
                    "longitude": s.longitude,
                    "scheduled_arrival": e.scheduled_arrival,
                    "scheduled_departure": e.scheduled_departure,
                }
            )
        sim = db.query(SimulationStateModel).filter(SimulationStateModel.bus_id == bus_id).first()
        if not sim and stops_info:
            sim = SimulationStateModel(
                simulation_id=f"SIM-{bus_id}",
                bus_id=bus_id,
                current_stop_index=0,
                segment_progress=0.0,
                simulated_lat=stops_info[0]["latitude"],
                simulated_lon=stops_info[0]["longitude"],
                simulation_time_min=float(parse_hhmm_to_minutes(bus.departure_time)),
                delay_minutes=0.0,
                speed_multiplier=12.0,
                traffic_mode="NORMAL",
                simulation_status="IDLE",
            )
            db.add(sim)
            db.commit()
            db.refresh(sim)
        return bus, route, stops_info, sim

    def build_snapshot(self, db: Session, bus_id: str) -> Optional[Dict[str, Any]]:
        bus, route, stops_info, sim = self._load_bus_context(db, bus_id)
        if not bus or not route or not sim or not stops_info:
            return None

        prediction = self.predictor.predict_stop_etas(
            stops_info=stops_info,
            distances_km=list(route.distance_between_stops),
            base_travel_times_min=list(route.estimated_travel_time),
            current_stop_index=sim.current_stop_index,
            segment_progress=sim.segment_progress,
            simulation_time_min=sim.simulation_time_min,
            accumulated_delay_min=sim.delay_minutes,
            stop_wait_min=bus.stop_wait_minutes,
            traffic_mode=sim.traffic_mode,
            max_random_delay_min=self.max_random_delay_min if sim.traffic_mode == "RANDOM" else 0.0,
        )

        # Compute bearing toward next stop
        bearing = 0.0
        if sim.current_stop_index + 1 < len(stops_info):
            nxt = stops_info[sim.current_stop_index + 1]
            bearing = round(calculate_bearing(sim.simulated_lat, sim.simulated_lon, nxt["latitude"], nxt["longitude"]), 1)

        return {
            "bus_id": bus.bus_id,
            "bus_name": bus.bus_name,
            "bus_type": bus.bus_type,
            "route_id": route.route_id,
            "route_name": route.route_name,
            "departure_time": bus.departure_time,
            "data_source": "SIMULATED_DEMO_DATA",
            "disclaimer": "SIMULATED BUS LOCATION – NOT ACTUAL GPS TRACKING",
            "simulation_id": sim.simulation_id,
            "simulation_status": sim.simulation_status,
            "simulation_time": format_minutes_hhmm(sim.simulation_time_min),
            "simulation_time_min": round(sim.simulation_time_min, 2),
            "current_stop_index": sim.current_stop_index,
            "current_stop_name": stops_info[min(sim.current_stop_index, len(stops_info) - 1)]["stop_name"],
            "segment_progress": round(sim.segment_progress, 3),
            "is_at_stop": bool(sim.is_at_stop),
            "simulated_position": {"lat": round(sim.simulated_lat, 6), "lon": round(sim.simulated_lon, 6)},
            "bearing": bearing,
            "speed_multiplier": sim.speed_multiplier,
            "traffic_mode": sim.traffic_mode,
            "delay_minutes": round(sim.delay_minutes, 1),
            "remaining_distance_km": prediction["remaining_distance_km"],
            "next_stop": prediction["next_stop"],
            "prediction_confidence": prediction["prediction_confidence"],
            "predicted_etas": prediction["predicted_etas"],
            "updated_at": (sim.updated_at or datetime.utcnow()).isoformat() + "Z",
        }

    def control(
        self,
        db: Session,
        bus_id: str,
        action: str,
        speed_multiplier: Optional[float] = None,
        traffic_mode: Optional[str] = None,
        inject_delay_minutes: Optional[float] = None,
    ) -> Optional[Dict[str, Any]]:
        bus, route, stops_info, sim = self._load_bus_context(db, bus_id)
        if not bus or not route or not sim or not stops_info:
            return None

        if speed_multiplier is not None:
            sim.speed_multiplier = max(1.0, min(120.0, float(speed_multiplier)))
        if traffic_mode is not None and traffic_mode.upper() in TRAFFIC_FACTORS:
            sim.traffic_mode = traffic_mode.upper()
            if sim.traffic_mode == "HEAVY_TRAFFIC":
                self.push_notification(
                    "DELAYED",
                    f"Simulated traffic delay on {bus.bus_name}",
                    "Heavy traffic mode enabled. Remaining stop ETAs have been dynamically recalculated.",
                    bus.bus_id,
                )
        if inject_delay_minutes is not None and inject_delay_minutes > 0:
            sim.delay_minutes += float(inject_delay_minutes)
            sim.simulation_time_min += float(inject_delay_minutes)
            bus.status = "DELAYED"
            self.push_notification(
                "ETA_UPDATED",
                f"ETA updated (+{inject_delay_minutes:.0f} min delay)",
                f"{bus.bus_name} received a simulated +{inject_delay_minutes:.0f} min traffic delay. Check updated arrival times or alternative buses.",
                bus.bus_id,
            )

        act = action.upper()
        if act == "START":
            if sim.simulation_status == "COMPLETED":
                sim.current_stop_index = 0
                sim.segment_progress = 0.0
                sim.delay_minutes = 0.0
                sim.simulation_time_min = float(parse_hhmm_to_minutes(bus.departure_time))
                sim.simulated_lat = stops_info[0]["latitude"]
                sim.simulated_lon = stops_info[0]["longitude"]
                sim.is_at_stop = 1
                sim.stop_wait_remaining = 0.5
            sim.simulation_status = "RUNNING"
            bus.status = "RUNNING"
            self.push_notification(
                "UPCOMING_STOP",
                f"Simulation started: {bus.bus_name}",
                f"Simulated movement started from {stops_info[0]['stop_name']}. (Not actual GPS)",
                bus.bus_id,
            )
        elif act == "PAUSE":
            sim.simulation_status = "PAUSED"
            bus.status = "PAUSED"
        elif act == "RESUME":
            if sim.simulation_status != "COMPLETED":
                sim.simulation_status = "RUNNING"
                bus.status = "RUNNING"
        elif act == "RESET":
            sim.current_stop_index = 0
            sim.segment_progress = 0.0
            sim.delay_minutes = 0.0
            sim.is_at_stop = 0
            sim.stop_wait_remaining = 0.0
            sim.simulation_time_min = float(parse_hhmm_to_minutes(bus.departure_time))
            sim.simulated_lat = stops_info[0]["latitude"]
            sim.simulated_lon = stops_info[0]["longitude"]
            sim.simulation_status = "IDLE"
            bus.status = "SCHEDULED"
            # Clear deduped alerts for this bus
            self._last_alert_keys = {k for k in self._last_alert_keys if not k.startswith(bus_id)}

        sim.updated_at = datetime.utcnow()
        db.commit()
        return self.build_snapshot(db, bus_id)

    def step_all(self, dt_seconds: float = 1.0) -> None:
        db = SessionLocal()
        try:
            running = (
                db.query(SimulationStateModel)
                .filter(SimulationStateModel.simulation_status == "RUNNING")
                .all()
            )
            for sim in running:
                bus, route, stops_info, _ = self._load_bus_context(db, sim.bus_id)
                if not bus or not route or not stops_info:
                    continue

                sim_delta_min = (dt_seconds * sim.speed_multiplier) / 60.0
                sim.simulation_time_min += sim_delta_min

                # Stop dwell wait handling
                if sim.is_at_stop:
                    sim.stop_wait_remaining -= sim_delta_min
                    if sim.stop_wait_remaining <= 0:
                        sim.is_at_stop = 0
                        sim.stop_wait_remaining = 0.0
                    sim.updated_at = datetime.utcnow()
                    continue

                idx = sim.current_stop_index
                n_stops = len(stops_info)
                if idx >= n_stops - 1:
                    sim.simulation_status = "COMPLETED"
                    bus.status = "COMPLETED"
                    sim.segment_progress = 1.0
                    sim.updated_at = datetime.utcnow()
                    continue

                profile = TRAFFIC_FACTORS.get(sim.traffic_mode, TRAFFIC_FACTORS["NORMAL"])
                base_seg_time = float(route.estimated_travel_time[idx])
                effective_seg_time = max(1.0, base_seg_time / profile["speed_factor"])

                # Add controlled simulated delay in RANDOM/HEAVY_TRAFFIC modes
                if sim.traffic_mode == "RANDOM" and random.random() < 0.08:
                    extra = round(random.uniform(0.5, min(2.0, self.max_random_delay_min)), 1)
                    sim.delay_minutes += extra
                    bus.status = "DELAYED"
                elif sim.traffic_mode == "HEAVY_TRAFFIC":
                    sim.delay_minutes += sim_delta_min * 0.35
                    bus.status = "DELAYED"
                elif sim.traffic_mode == "SLOW":
                    sim.delay_minutes += sim_delta_min * 0.14

                sim.segment_progress += sim_delta_min / effective_seg_time

                if sim.segment_progress >= 1.0:
                    sim.current_stop_index += 1
                    sim.segment_progress = 0.0
                    arrived = stops_info[sim.current_stop_index]
                    sim.simulated_lat = arrived["latitude"]
                    sim.simulated_lon = arrived["longitude"]
                    if sim.current_stop_index >= n_stops - 1:
                        sim.simulation_status = "COMPLETED"
                        bus.status = "COMPLETED"
                        self.push_notification(
                            "UPCOMING_STOP",
                            f"Completed: {bus.bus_name}",
                            f"Simulated bus arrived at final destination {arrived['stop_name']}.",
                            bus.bus_id,
                        )
                    else:
                        sim.is_at_stop = 1
                        sim.stop_wait_remaining = float(bus.stop_wait_minutes)
                        alert_key = f"{bus.bus_id}-stop-{sim.current_stop_index}"
                        if alert_key not in self._last_alert_keys:
                            self._last_alert_keys.add(alert_key)
                            self.push_notification(
                                "UPCOMING_STOP",
                                f"Stopped at {arrived['stop_name']}",
                                f"{bus.bus_name} is waiting at {arrived['stop_name']} (simulated stop dwell).",
                                bus.bus_id,
                            )
                else:
                    a = stops_info[idx]
                    b = stops_info[idx + 1]
                    lat, lon = interpolate_point(a["latitude"], a["longitude"], b["latitude"], b["longitude"], sim.segment_progress)
                    sim.simulated_lat = lat
                    sim.simulated_lon = lon

                    # Trigger "arriving soon" notification past 80% of segment
                    alert_key = f"{bus.bus_id}-soon-{idx + 1}"
                    if sim.segment_progress >= 0.80 and alert_key not in self._last_alert_keys:
                        self._last_alert_keys.add(alert_key)
                        self.push_notification(
                            "ARRIVING_SOON",
                            f"Arriving soon at {b['stop_name']}",
                            f"{bus.bus_name} is approaching {b['stop_name']} (simulated position).",
                            bus.bus_id,
                        )

                sim.updated_at = datetime.utcnow()
            db.commit()
        finally:
            db.close()

    async def start_background_loop(self) -> None:
        if self._task and not self._task.done():
            return

        async def _loop():
            while True:
                try:
                    self.step_all(1.0)
                except Exception as exc:
                    print(f"[Road Mitra Sim] loop error: {exc}")
                await asyncio.sleep(1.0)

        self._task = asyncio.create_task(_loop())

    async def stop_background_loop(self) -> None:
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None


sim_manager = SimulationManager()
