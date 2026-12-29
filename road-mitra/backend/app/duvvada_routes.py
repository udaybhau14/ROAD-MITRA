"""FastAPI Router for Road Mitra — Advanced Duvvada Railway Station Bus Connectivity."""
import json
import urllib.request
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, HTTPException, Query

from .duvvada_seed import DUVVADA_HUB, DUVVADA_LANDMARKS, DUVVADA_ROUTES, DUVVADA_STOPS, NEARBY_VILLAGES
from .geo import haversine_km

router = APIRouter(prefix="/api/duvvada", tags=["Duvvada Railway Station Connectivity"])


def _enrich_duvvada_route(r: Dict[str, Any]) -> Dict[str, Any]:
    stops_out = []
    total_km = 0.0
    seq = r["stops"]
    for i, sid in enumerate(seq):
        st = DUVVADA_STOPS.get(sid)
        if not st:
            continue
        leg_km = 0.0
        if i > 0 and seq[i - 1] in DUVVADA_STOPS:
            p = DUVVADA_STOPS[seq[i - 1]]
            leg_km = round(haversine_km(p["lat"], p["lon"], st["lat"], st["lon"]), 2)
            total_km += leg_km
        role = "START" if i == 0 else "DESTINATION" if i == len(seq) - 1 else "INTERCHANGE" if st.get("is_interchange") else "INTERMEDIATE"
        stops_out.append(
            {
                "stop_id": st["id"],
                "stop_name": st["name"],
                "stop_sequence": i + 1,
                "latitude": st["lat"],
                "longitude": st["lon"],
                "locality": st["locality"],
                "role": role,
                "is_interchange": bool(st.get("is_interchange")),
                "leg_distance_km": leg_km,
                "scheduled_arrival": "Schedule not verified",
                "scheduled_departure": "Schedule not verified",
            }
        )
    road_km = round(total_km * 1.28, 1)
    est_min = max(10, round((road_km / 22.0) * 60)) if road_km > 0 else 0
    return {
        "bus_number": r["bus_number"],
        "bus_type": r["bus_type"],
        "route_name": r["route_name"],
        "origin": stops_out[0]["stop_name"] if stops_out else "",
        "destination": stops_out[-1]["stop_name"] if stops_out else "",
        "total_stops": len(stops_out),
        "route_distance_km": road_km,
        "estimated_duration_min": est_min,
        "featured": bool(r.get("featured")),
        "verification_status": r["verification_status"],
        "schedule_status": r["schedule_status"],
        "source_note": r.get("source_note", "Cataloged route candidate — verify stops & timings with APSRTC."),
        "stops": stops_out,
    }


@router.get("/overview")
def duvvada_overview():
    return {
        "ok": True,
        "hub": DUVVADA_HUB,
        "routes_count": len(DUVVADA_ROUTES),
        "featured_routes": ["38Y", "400K", "311"],
        "villages_count": len(NEARBY_VILLAGES),
        "landmarks_count": len(DUVVADA_LANDMARKS),
        "tracking_note": "Actual GPS checked against APSRTC GTFS-RT (port 4000); otherwise shows Predicted Location.",
    }


@router.get("/routes")
def duvvada_routes(q: Optional[str] = None):
    ql = q.strip().lower() if q else ""
    out = []
    for r in DUVVADA_ROUTES:
        names = " ".join(DUVVADA_STOPS[s]["name"].lower() for s in r["stops"] if s in DUVVADA_STOPS)
        if ql and ql not in r["bus_number"].lower() and ql not in r["route_name"].lower() and ql not in names:
            continue
        out.append(_enrich_duvvada_route(r))
    out.sort(key=lambda x: (0 if x["featured"] else 1, x["bus_number"]))
    return {"ok": True, "count": len(out), "data": out}


@router.get("/routes/{bus_number}")
def duvvada_route_detail(bus_number: str):
    key = bus_number.strip().upper()
    r = next((x for x in DUVVADA_ROUTES if x["bus_number"].upper() == key), None)
    if not r:
        raise HTTPException(status_code=404, detail=f"Route '{bus_number}' not found in Duvvada connectivity database.")
    return {"ok": True, "data": _enrich_duvvada_route(r)}


@router.get("/villages")
def duvvada_villages(q: Optional[str] = None, connectivity: Optional[str] = None):
    ql = q.strip().lower() if q else ""
    cf = connectivity.strip().upper() if connectivity else ""
    out = []
    for v in NEARBY_VILLAGES:
        if cf and v["connectivity"] != cf:
            continue
        if ql and ql not in v["name"].lower() and ql not in v["nearest_stop"].lower() and not any(ql in lm.lower() for lm in v["landmarks"]):
            continue
        dist = round(haversine_km(DUVVADA_HUB["lat"], DUVVADA_HUB["lon"], v["lat"], v["lon"]) * 1.25, 1)
        est_min = max(5, round((dist / 24.0) * 60))
        out.append({**v, "distance_from_duvvada_km": dist, "estimated_travel_min": est_min})
    out.sort(key=lambda x: x["distance_from_duvvada_km"])
    return {"ok": True, "count": len(out), "data": out}


@router.get("/landmarks")
def duvvada_landmarks(q: Optional[str] = None, category: Optional[str] = None):
    ql = q.strip().lower() if q else ""
    cl = category.strip().lower() if category else ""
    out = []
    for lm in DUVVADA_LANDMARKS:
        if cl and cl != lm["category"].lower():
            continue
        if ql and ql not in lm["name"].lower() and ql not in lm["nearest_stop"].lower():
            continue
        walk_min = max(1, round((lm["walk_km"] / 4.8) * 60))
        dist_dvv = round(haversine_km(DUVVADA_HUB["lat"], DUVVADA_HUB["lon"], lm["lat"], lm["lon"]) * 1.25, 1)
        out.append({**lm, "walking_minutes": walk_min, "distance_from_duvvada_km": dist_dvv})
    return {"ok": True, "count": len(out), "data": out}


@router.get("/plan")
def duvvada_plan(origin: str = Query(..., min_length=1)):
    q = origin.strip().lower()
    # 1. Check direct Duvvada stops matching origin
    matched_sids = {sid for sid, st in DUVVADA_STOPS.items() if q in st["name"].lower() or q in st["locality"].lower()}
    # 2. Check nearby villages
    matched_village = next((v for v in NEARBY_VILLAGES if q in v["name"].lower()), None)
    if matched_village:
        for sid, st in DUVVADA_STOPS.items():
            if st["name"].lower() in matched_village["nearest_stop"].lower() or matched_village["name"].lower() in st["name"].lower():
                matched_sids.add(sid)

    direct = []
    connecting = []
    for r in DUVVADA_ROUTES:
        seq = r["stops"]
        has_dvv = "DVV" in seq
        match_idx = next((i for i, sid in enumerate(seq) if sid in matched_sids), None)
        if has_dvv and match_idx is not None:
            dvv_idx = seq.index("DVV")
            if match_idx < dvv_idx:
                enriched = _enrich_duvvada_route(r)
                seg = enriched["stops"][match_idx : dvv_idx + 1]
                km = round(sum(s["leg_distance_km"] for s in seg[1:]) * 1.28, 1)
                direct.append(
                    {
                        "bus_number": r["bus_number"],
                        "bus_type": r["bus_type"],
                        "boarding_stop": seg[0]["stop_name"],
                        "destination_stop": "Duvvada Railway Station",
                        "stops_count": len(seg),
                        "intermediate_stops": seg,
                        "distance_km": km,
                        "estimated_duration_min": max(5, round((km / 22.0) * 60)),
                        "verification_status": r["verification_status"],
                        "next_scheduled_departure": "Schedule not verified",
                    }
                )
        elif not has_dvv and match_idx is not None:
            connecting.append(
                {
                    "first_bus": r["bus_number"],
                    "route_name": r["route_name"],
                    "suggestion": "Transfer at NAD Junction, RTC Complex, or Kurmannapalem to 38Y / 400K / 311 for Duvvada.",
                    "schedule_status": "Schedule not verified",
                }
            )

    direct.sort(key=lambda d: (0 if d["verification_status"] == "REFERENCE_ROUTE" else 1, d["stops_count"]))
    return {
        "ok": True,
        "origin": origin,
        "destination": "Duvvada Railway Station",
        "village_match": matched_village,
        "direct_count": len(direct),
        "direct_buses": direct,
        "connecting_options": connecting,
        "walking_url": f"https://www.openstreetmap.org/directions?to={DUVVADA_HUB['lat']}%2C{DUVVADA_HUB['lon']}",
    }


@router.get("/timetable/{bus_number}")
def duvvada_timetable(bus_number: str):
    key = bus_number.strip().upper()
    r = next((x for x in DUVVADA_ROUTES if x["bus_number"].upper() == key), None)
    if not r:
        raise HTTPException(status_code=404, detail=f"Bus '{bus_number}' not found.")
    gtfs_matches: List[Dict[str, Any]] = []
    try:
        with urllib.request.urlopen("http://127.0.0.1:4000/api/routes?q=Duvvada&limit=5", timeout=2.0) as resp:
            gtfs_matches = json.loads(resp.read().decode("utf-8")).get("data", [])
    except Exception:
        gtfs_matches = []
    return {
        "ok": True,
        "bus_number": r["bus_number"],
        "route_name": r["route_name"],
        "first_departure": "Schedule not verified",
        "last_departure": "Schedule not verified",
        "frequency": "Schedule not verified",
        "total_daily_trips": "Schedule not verified",
        "periods": {
            "morning": "Schedule not verified",
            "afternoon": "Schedule not verified",
            "evening": "Schedule not verified",
            "night": "Schedule not verified",
        },
        "source_note": "No confirmed official APSRTC timetable imported yet. Never fabricating timings.",
        "verification_status": r["verification_status"],
        "gtfs_cross_reference": gtfs_matches,
    }


@router.get("/live")
def duvvada_live_tracking():
    """Checks the live APSRTC GTFS-RT backend on port 4000 for vehicles near Duvvada (15 km radius)."""
    try:
        with urllib.request.urlopen("http://127.0.0.1:4000/api/tracking/vehicles?limit=500", timeout=2.5) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
            vehicles = payload.get("data", [])
            nearby = []
            for v in vehicles:
                dist = haversine_km(DUVVADA_HUB["lat"], DUVVADA_HUB["lon"], v["lat"], v["lon"])
                if dist <= 15.0:
                    nearby.append({**v, "distance_from_duvvada_km": round(dist, 2), "tracking_type": "LIVE_GPS"})
            nearby.sort(key=lambda x: x["distance_from_duvvada_km"])
            return {
                "ok": True,
                "tracking_type": "LIVE_GPS" if nearby else "LIVE_GPS_NO_MATCH_NEAR_DVV",
                "feed_status": payload.get("feedStatus", {}),
                "count": len(nearby),
                "data": nearby[:25],
            }
    except Exception:
        return {
            "ok": True,
            "tracking_type": "PREDICTED_LOCATION",
            "message": "Live GPS feed temporarily unavailable. Showing PREDICTED LOCATION mode only.",
            "count": 0,
            "data": [],
        }
