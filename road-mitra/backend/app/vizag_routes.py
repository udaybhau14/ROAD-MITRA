"""FastAPI Router for Road Mitra — Visakhapatnam Smart Bus Tracking System.

Includes:
- Complete Visakhapatnam stations & hubs (with landmarks, facilities, connecting routes)
- All 42+ requested Vizag bus numbers with ordered intermediate stops & reverse/return routes
- Smart source-to-destination journey planner (direct + 1-transfer alternatives + landmark search)
- Honest verification status ("Schedule not verified" unless backed by live GTFS)
- Optional live cross-reference against the running APSRTC GTFS backend (port 4000)
"""
from typing import Any, Dict, List, Optional
import json
import urllib.request
from fastapi import APIRouter, HTTPException, Query

from .geo import haversine_km
from .vizag_seed import VIZAG_ROUTES, VIZAG_STATIONS

router = APIRouter(prefix="/api/vizag", tags=["Visakhapatnam Smart Bus Network"])

STATIONS_BY_ID: Dict[str, Dict[str, Any]] = {s["id"]: s for s in VIZAG_STATIONS}
ROUTES_BY_NUM: Dict[str, Dict[str, Any]] = {r["route_number"].upper(): r for r in VIZAG_ROUTES}


def _enrich_route(r: Dict[str, Any], reverse: bool = False) -> Dict[str, Any]:
    seq = list(reversed(r["stops"])) if reverse else list(r["stops"])
    stops_detail = []
    total_km = 0.0
    for i, sid in enumerate(seq):
        st = STATIONS_BY_ID.get(sid)
        if not st:
            continue
        leg_km = 0.0
        if i > 0:
            prev = STATIONS_BY_ID.get(seq[i - 1])
            if prev:
                leg_km = round(haversine_km(prev["lat"], prev["lon"], st["lat"], st["lon"]), 2)
                total_km += leg_km
        # Find connecting routes at this stop (interchange indicator)
        connecting = [
            other["route_number"]
            for other in VIZAG_ROUTES
            if sid in other["stops"] and other["route_number"] != r["route_number"]
        ]
        stops_detail.append(
            {
                "stop_id": st["id"],
                "stop_name": st["name"],
                "stop_sequence": i + 1,
                "latitude": st["lat"],
                "longitude": st["lon"],
                "landmarks": st["landmarks"],
                "facilities": st["facilities"],
                "is_interchange": len(connecting) >= 2,
                "connecting_routes": connecting[:10],
                "leg_distance_km": leg_km,
                "scheduled_arrival": "Schedule not verified",
                "scheduled_departure": "Schedule not verified",
            }
        )
    # Approximate city bus road factor (1.28x straight-line) & 22 km/h average urban speed
    road_km = round(total_km * 1.28, 1)
    est_min = max(8, round((road_km / 22.0) * 60)) if road_km > 0 else 0
    origin_name = stops_detail[0]["stop_name"] if stops_detail else ""
    dest_name = stops_detail[-1]["stop_name"] if stops_detail else ""

    return {
        "route_number": r["route_number"],
        "service_type": r["service_type"],
        "route_name": f"{origin_name} → {dest_name}" if reverse else r["route_name"],
        "direction": "RETURN" if reverse else "FORWARD",
        "origin": origin_name,
        "destination": dest_name,
        "total_stops": len(stops_detail),
        "total_distance_km": road_km,
        "estimated_duration_min": est_min,
        "verification_status": r["verification_status"],
        "schedule_status": r["schedule_status"],
        "source_note": r.get("source_note", "Cataloged Vizag bus route — verify exact stops and timetable with APSRTC."),
        "stops": stops_detail,
    }


def _match_station_ids(query: str) -> List[str]:
    q = query.strip().lower()
    if not q:
        return []
    hits = []
    for s in VIZAG_STATIONS:
        if (
            q == s["id"].lower()
            or q in s["name"].lower()
            or any(q in lm.lower() for lm in s["landmarks"])
            or any(q in fac.lower() for fac in s["facilities"])
        ):
            hits.append(s["id"])
    return hits


@router.get("/overview")
def vizag_overview():
    ref_count = sum(1 for r in VIZAG_ROUTES if r["verification_status"] == "REFERENCE_ROUTE")
    hubs_count = sum(1 for s in VIZAG_STATIONS if s.get("is_hub"))
    return {
        "ok": True,
        "city": "Visakhapatnam",
        "total_stations": len(VIZAG_STATIONS),
        "major_hubs": hubs_count,
        "total_routes": len(VIZAG_ROUTES),
        "reference_routes": ref_count,
        "cataloged_routes": len(VIZAG_ROUTES) - ref_count,
        "schedule_policy": "Unverified timetables are strictly labeled 'Schedule not verified' — never fabricated.",
    }


@router.get("/stations")
def vizag_stations(q: Optional[str] = None, hubs_only: bool = False):
    results = []
    matched_ids = set(_match_station_ids(q)) if q else None
    for s in VIZAG_STATIONS:
        if matched_ids is not None and s["id"] not in matched_ids:
            continue
        if hubs_only and not s.get("is_hub"):
            continue
        connecting = [r["route_number"] for r in VIZAG_ROUTES if s["id"] in r["stops"]]
        results.append(
            {
                **s,
                "connecting_routes": connecting,
                "route_count": len(connecting),
            }
        )
    return {"ok": True, "count": len(results), "data": results}


@router.get("/stations/nearby")
def vizag_nearby_stations(
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    limit: int = Query(10, ge=1, le=30),
):
    out = []
    for s in VIZAG_STATIONS:
        dist = haversine_km(lat, lon, s["lat"], s["lon"])
        road_walk_km = round(dist * 1.25, 2)
        walk_min = max(1, round((road_walk_km / 4.8) * 60))
        connecting = [r["route_number"] for r in VIZAG_ROUTES if s["id"] in r["stops"]]
        reachable = sorted(
            {
                STATIONS_BY_ID[sid]["name"]
                for r in VIZAG_ROUTES
                if s["id"] in r["stops"]
                for sid in r["stops"]
                if sid != s["id"] and sid in STATIONS_BY_ID
            }
        )
        out.append(
            {
                **s,
                "distance_km": round(dist, 2),
                "walking_distance_km": road_walk_km,
                "walking_minutes": walk_min,
                "connecting_routes": connecting,
                "reachable_destinations": reachable[:12],
                "next_scheduled_bus": "Schedule not verified",
            }
        )
    out.sort(key=lambda x: x["distance_km"])
    return {"ok": True, "count": min(limit, len(out)), "data": out[:limit]}


@router.get("/routes")
def vizag_routes(q: Optional[str] = None, service_type: Optional[str] = None):
    ql = q.strip().lower() if q else ""
    sl = service_type.strip().lower() if service_type else ""
    out = []
    for r in VIZAG_ROUTES:
        if sl and sl not in r["service_type"].lower():
            continue
        if ql:
            stop_names = " ".join(STATIONS_BY_ID[sid]["name"].lower() for sid in r["stops"] if sid in STATIONS_BY_ID)
            if (
                ql not in r["route_number"].lower()
                and ql not in r["route_name"].lower()
                and ql not in stop_names
            ):
                continue
        origin = STATIONS_BY_ID[r["stops"][0]]["name"]
        dest = STATIONS_BY_ID[r["stops"][-1]]["name"]
        out.append(
            {
                "route_number": r["route_number"],
                "service_type": r["service_type"],
                "route_name": r["route_name"],
                "origin": origin,
                "destination": dest,
                "total_stops": len(r["stops"]),
                "verification_status": r["verification_status"],
                "schedule_status": r["schedule_status"],
            }
        )
    return {"ok": True, "count": len(out), "data": out}


@router.get("/routes/{route_number}")
def vizag_route_detail(route_number: str, direction: str = Query("forward")):
    r = ROUTES_BY_NUM.get(route_number.strip().upper())
    if not r:
        raise HTTPException(status_code=404, detail=f"Visakhapatnam bus route '{route_number}' not found.")
    is_reverse = direction.lower() == "return"
    forward_data = _enrich_route(r, reverse=is_reverse)
    return {
        "ok": True,
        "data": forward_data,
        "has_return_route": True,
        "reverse_origin": forward_data["destination"],
        "reverse_destination": forward_data["origin"],
    }


@router.get("/plan")
def vizag_journey_plan(
    origin: str = Query(..., min_length=1),
    destination: str = Query(..., min_length=1),
):
    from_ids = _match_station_ids(origin)
    to_ids = _match_station_ids(destination)
    if not from_ids or not to_ids:
        return {
            "ok": True,
            "origin": origin,
            "destination": destination,
            "direct_routes": [],
            "transfer_routes": [],
            "message": "No matching Visakhapatnam stations or landmarks found.",
        }

    direct: List[Dict[str, Any]] = []
    from_set, to_set = set(from_ids), set(to_ids)

    for r in VIZAG_ROUTES:
        for rev in (False, True):
            seq = list(reversed(r["stops"])) if rev else list(r["stops"])
            src_idx = next((i for i, sid in enumerate(seq) if sid in from_set), None)
            dst_idx = next((i for i, sid in enumerate(seq) if sid in to_set and (src_idx is None or i > src_idx)), None)
            if src_idx is not None and dst_idx is not None and dst_idx > src_idx:
                enriched = _enrich_route(r, reverse=rev)
                seg_stops = enriched["stops"][src_idx : dst_idx + 1]
                seg_km = round(sum(s["leg_distance_km"] for s in seg_stops[1:]) * 1.28, 1)
                est_min = max(5, round((seg_km / 22.0) * 60))
                direct.append(
                    {
                        "route_number": r["route_number"],
                        "service_type": r["service_type"],
                        "direction": "RETURN" if rev else "FORWARD",
                        "boarding_stop": seg_stops[0]["stop_name"],
                        "alighting_stop": seg_stops[-1]["stop_name"],
                        "stops_count": len(seg_stops),
                        "intermediate_stops": seg_stops,
                        "distance_km": seg_km,
                        "estimated_duration_min": est_min,
                        "verification_status": r["verification_status"],
                        "next_scheduled_departure": "Schedule not verified",
                    }
                )
                break  # Only include valid direction once per bus number

    direct.sort(key=lambda d: (0 if d["verification_status"] == "REFERENCE_ROUTE" else 1, d["stops_count"]))

    # 1-transfer alternatives when needed or as additional options
    transfers: List[Dict[str, Any]] = []
    seen_pairs = set()
    if len(direct) < 4:
        for r1 in VIZAG_ROUTES:
            seq1 = r1["stops"]
            s1 = next((i for i, sid in enumerate(seq1) if sid in from_set), None)
            if s1 is None:
                continue
            for hub_sid in seq1:
                if hub_sid in from_set or hub_sid in to_set:
                    continue
                for r2 in VIZAG_ROUTES:
                    if r2["route_number"] == r1["route_number"]:
                        continue
                    if hub_sid in r2["stops"] and any(t in r2["stops"] for t in to_set):
                        key = (r1["route_number"], r2["route_number"], hub_sid)
                        if key in seen_pairs:
                            continue
                        seen_pairs.add(key)
                        transfers.append(
                            {
                                "first_bus": r1["route_number"],
                                "second_bus": r2["route_number"],
                                "interchange_station": STATIONS_BY_ID[hub_sid]["name"],
                                "boarding_stop": STATIONS_BY_ID[seq1[s1]]["name"],
                                "alighting_stop": STATIONS_BY_ID[next(t for t in r2["stops"] if t in to_set)]["name"],
                                "schedule_status": "Schedule not verified",
                            }
                        )
                        if len(transfers) >= 6:
                            break
                if len(transfers) >= 6:
                    break
            if len(transfers) >= 6:
                break

    return {
        "ok": True,
        "origin": origin,
        "destination": destination,
        "direct_count": len(direct),
        "direct_routes": direct,
        "transfer_routes": transfers,
        "message": None if direct or transfers else "No direct or 1-transfer routes found.",
    }


@router.get("/timetables/{route_number}")
def vizag_timetable(route_number: str):
    """Returns timetable metadata and optionally cross-references the live APSRTC GTFS server on port 4000."""
    r = ROUTES_BY_NUM.get(route_number.strip().upper())
    if not r:
        raise HTTPException(status_code=404, detail=f"Bus route '{route_number}' not found.")

    gtfs_matches: List[Dict[str, Any]] = []
    try:
        origin_name = STATIONS_BY_ID[r["stops"][0]]["name"]
        url = f"http://127.0.0.1:4000/api/routes?q={urllib.request.quote(origin_name)}&limit=5"
        with urllib.request.urlopen(url, timeout=2.0) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
            gtfs_matches = payload.get("data", [])
    except Exception:
        gtfs_matches = []

    return {
        "ok": True,
        "route_number": r["route_number"],
        "route_name": r["route_name"],
        "service_type": r["service_type"],
        "first_departure": "Schedule not verified",
        "last_departure": "Schedule not verified",
        "frequency_minutes": "Schedule not verified",
        "weekday_weekend_note": "Schedule not verified — check official APSRTC portal (apsrtc.ap.gov.in) or imported GTFS matches below.",
        "verification_status": r["verification_status"],
        "gtfs_cross_reference": gtfs_matches,
    }
