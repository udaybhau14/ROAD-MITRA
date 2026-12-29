"""Seed demonstration dataset for Road Mitra.

Uses realistic Andhra Pradesh geographic coordinates (Eluru -> Nuzvid corridor,
Vijayawada -> Eluru, and Vijayawada -> Guntur demo routes).
All schedules and service names are explicitly labeled as SAMPLE_DEMO_DATA.
"""
from sqlalchemy.orm import Session

from .database import BusModel, BusStop, RouteModel, SimulationStateModel, TimetableEntry
from .geo import format_minutes_hhmm, haversine_km, parse_hhmm_to_minutes

DEMO_STOPS = [
    # Route 1: Eluru -> Nuzvid (Primary innovation demo corridor)
    {"stop_id": "ELR", "stop_name": "Eluru Old Bus Stand", "latitude": 16.7107, "longitude": 81.0952, "town": "Eluru"},
    {"stop_id": "DND", "stop_name": "Denduluru Cross Road", "latitude": 16.7623, "longitude": 81.0315, "town": "Denduluru"},
    {"stop_id": "TGM", "stop_name": "Taripalli Gudimala", "latitude": 16.7845, "longitude": 80.9612, "town": "Taripalli Gudimala"},
    {"stop_id": "GVP", "stop_name": "Gollapudi / Gopannapalem", "latitude": 16.7988, "longitude": 80.9090, "town": "Gopannapalem"},
    {"stop_id": "NZV", "stop_name": "Nuzvid Bus Stand", "latitude": 16.7875, "longitude": 80.8465, "town": "Nuzvid"},
    # Route 2: Vijayawada -> Eluru
    {"stop_id": "VJA", "stop_name": "Vijayawada PNBS", "latitude": 16.5062, "longitude": 80.6480, "town": "Vijayawada"},
    {"stop_id": "GNR", "stop_name": "Gannavaram Bus Stop", "latitude": 16.5419, "longitude": 80.8050, "town": "Gannavaram"},
    {"stop_id": "HNJ", "stop_name": "Hanuman Junction", "latitude": 16.6345, "longitude": 80.9642, "town": "Hanuman Junction"},
    # Route 3: Vijayawada -> Guntur
    {"stop_id": "TDP", "stop_name": "Tadepalli Cross Road", "latitude": 16.4663, "longitude": 80.6042, "town": "Tadepalli"},
    {"stop_id": "MGL", "stop_name": "Mangalagiri Bus Stand", "latitude": 16.4307, "longitude": 80.5680, "town": "Mangalagiri"},
    {"stop_id": "KZA", "stop_name": "Kaza Toll Plaza", "latitude": 16.3924, "longitude": 80.5260, "town": "Kaza"},
    {"stop_id": "GNT", "stop_name": "Guntur NTR Bus Stand", "latitude": 16.3067, "longitude": 80.4365, "town": "Guntur"},
]

DEMO_ROUTES = [
    {
        "route_id": "RM-R1",
        "route_name": "Eluru → Nuzvid (via Taripalli Gudimala)",
        "stop_sequence": ["ELR", "DND", "TGM", "GVP", "NZV"],
        "estimated_travel_time": [13.0, 13.0, 13.0, 13.0],
    },
    {
        "route_id": "RM-R2",
        "route_name": "Vijayawada → Eluru Express Corridor",
        "stop_sequence": ["VJA", "GNR", "HNJ", "ELR"],
        "estimated_travel_time": [28.0, 32.0, 22.0],
    },
    {
        "route_id": "RM-R3",
        "route_name": "Vijayawada → Guntur Amaravati Corridor",
        "stop_sequence": ["VJA", "TDP", "MGL", "KZA", "GNT"],
        "estimated_travel_time": [12.0, 10.0, 11.0, 18.0],
    },
]

DEMO_BUSES = [
    {
        "bus_id": "RM-BUS-101",
        "bus_name": "Eluru – Nuzvid Morning Express",
        "bus_type": "Express",
        "route_id": "RM-R1",
        "departure_time": "07:30 AM",
        "avg_speed_kmh": 36.0,
        "stop_wait_minutes": 2.0,
    },
    {
        "bus_id": "RM-BUS-102",
        "bus_name": "Eluru – Nuzvid Ordinary Shuttle",
        "bus_type": "Palle Velugu",
        "route_id": "RM-R1",
        "departure_time": "08:00 AM",
        "avg_speed_kmh": 32.0,
        "stop_wait_minutes": 2.5,
    },
    {
        "bus_id": "RM-BUS-103",
        "bus_name": "Eluru – Nuzvid Midday Connector",
        "bus_type": "Ultra Deluxe",
        "route_id": "RM-R1",
        "departure_time": "09:15 AM",
        "avg_speed_kmh": 40.0,
        "stop_wait_minutes": 1.5,
    },
    {
        "bus_id": "RM-BUS-201",
        "bus_name": "Vijayawada – Eluru Fast Express",
        "bus_type": "Express",
        "route_id": "RM-R2",
        "departure_time": "07:45 AM",
        "avg_speed_kmh": 44.0,
        "stop_wait_minutes": 2.0,
    },
    {
        "bus_id": "RM-BUS-301",
        "bus_name": "Vijayawada – Guntur Super Luxury",
        "bus_type": "Super Luxury",
        "route_id": "RM-R3",
        "departure_time": "08:10 AM",
        "avg_speed_kmh": 42.0,
        "stop_wait_minutes": 1.5,
    },
    {
        "bus_id": "RM-BUS-302",
        "bus_name": "Vijayawada – Guntur City Metro",
        "bus_type": "Metro Express",
        "route_id": "RM-R3",
        "departure_time": "08:30 AM",
        "avg_speed_kmh": 38.0,
        "stop_wait_minutes": 2.0,
    },
]


def rebuild_timetable_for_bus(db: Session, bus: BusModel, route: RouteModel) -> None:
    db.query(TimetableEntry).filter(TimetableEntry.bus_id == bus.bus_id).delete()
    cursor = float(parse_hhmm_to_minutes(bus.departure_time))
    seq = route.stop_sequence
    times = route.estimated_travel_time
    for idx, stop_id in enumerate(seq):
        if idx > 0:
            cursor += float(times[idx - 1])
        arr_str = format_minutes_hhmm(cursor)
        dep_cursor = cursor + (float(bus.stop_wait_minutes) if 0 < idx < len(seq) - 1 else 0.0)
        dep_str = format_minutes_hhmm(dep_cursor)
        cursor = dep_cursor
        db.add(
            TimetableEntry(
                bus_id=bus.bus_id,
                stop_id=stop_id,
                stop_sequence_index=idx,
                scheduled_arrival=arr_str,
                scheduled_departure=dep_str,
            )
        )


def seed_database(db: Session) -> None:
    """Idempotently populate Road Mitra sample stops, routes, buses, timetables, and simulations."""
    if db.query(BusStop).count() > 0:
        return

    stop_map = {}
    for s in DEMO_STOPS:
        obj = BusStop(**s, data_source="DEMO_VERIFIED_COORDS")
        db.add(obj)
        stop_map[s["stop_id"]] = s
    db.flush()

    route_map = {}
    for r in DEMO_ROUTES:
        seq = r["stop_sequence"]
        dists = []
        for i in range(len(seq) - 1):
            a = stop_map[seq[i]]
            b = stop_map[seq[i + 1]]
            dists.append(round(haversine_km(a["latitude"], a["longitude"], b["latitude"], b["longitude"]), 2))
        route_obj = RouteModel(
            route_id=r["route_id"],
            route_name=r["route_name"],
            stop_sequence=seq,
            distance_between_stops=dists,
            estimated_travel_time=r["estimated_travel_time"],
            data_source="SAMPLE_DEMO_DATA",
        )
        db.add(route_obj)
        route_map[r["route_id"]] = route_obj
    db.flush()

    for b in DEMO_BUSES:
        route_obj = route_map[b["route_id"]]
        start_stop = route_obj.stop_sequence[0]
        dest_stop = route_obj.stop_sequence[-1]
        bus_obj = BusModel(
            bus_id=b["bus_id"],
            bus_name=b["bus_name"],
            bus_type=b["bus_type"],
            route_id=b["route_id"],
            start_stop=start_stop,
            destination_stop=dest_stop,
            departure_time=b["departure_time"],
            avg_speed_kmh=b["avg_speed_kmh"],
            stop_wait_minutes=b["stop_wait_minutes"],
            status="SCHEDULED",
            data_source="SAMPLE_DEMO_DATA",
        )
        db.add(bus_obj)
        db.flush()
        rebuild_timetable_for_bus(db, bus_obj, route_obj)

        origin = stop_map[start_stop]
        db.add(
            SimulationStateModel(
                simulation_id=f"SIM-{b['bus_id']}",
                bus_id=b["bus_id"],
                current_stop_index=0,
                segment_progress=0.0,
                simulated_lat=origin["latitude"],
                simulated_lon=origin["longitude"],
                simulation_time_min=float(parse_hhmm_to_minutes(b["departure_time"])),
                delay_minutes=0.0,
                speed_multiplier=12.0,
                traffic_mode="NORMAL",
                predicted_etas=[],
                simulation_status="IDLE",
            )
        )

    db.commit()
