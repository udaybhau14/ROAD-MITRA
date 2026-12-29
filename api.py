from datetime import datetime, timedelta
import difflib
import heapq
import os
import pickle

from fastapi import FastAPI, HTTPException, Query
import numpy as np
import pandas as pd
from pydantic import BaseModel
import requests

try:
    from rapidfuzz import fuzz, process
    HAS_RAPIDFUZZ = True
except ImportError:
    HAS_RAPIDFUZZ = False

GRAPH_PATH = "apsrtc_directed_time_table_weighted_graph.pkl"
CSV_PATH = "data.csv"


def ensure_graph_downloaded() -> None:
    if not os.path.exists(GRAPH_PATH):
        print("Downloading graph file...")
        url = (
            "https://github.com/Surya8321/apsrtc_api/releases/download/"
            "V.10/apsrtc_directed_time_table_weighted_graph.pkl"
        )
        r = requests.get(url, timeout=120)
        r.raise_for_status()
        with open(GRAPH_PATH, "wb") as f:
            f.write(r.content)
        print("Graph downloaded successfully!")


ensure_graph_downloaded()

app = FastAPI(title="APSRTC Bus Route & Voice Summary API")


class RouteRequest(BaseModel):
    source: int
    target: int


# ============================
# 1. HAVERSINE + MIDPOINT
# ============================
def haversine_vectorized(lat1, lon1, lat2, lon2):
    R = 6371.0
    lat1, lon1, lat2, lon2 = map(np.radians, [lat1, lon1, lat2, lon2])

    dlat = lat2 - lat1
    dlon = lon2 - lon1

    a = np.sin(dlat / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin(dlon / 2) ** 2
    return 2 * R * np.arcsin(np.sqrt(np.clip(a, 0.0, 1.0)))


def midpoint(lat1, lon1, lat2, lon2):
    lat1, lon1, lat2, lon2 = map(np.radians, [lat1, lon1, lat2, lon2])

    bx = np.cos(lat2) * np.cos(lon2 - lon1)
    by = np.cos(lat2) * np.sin(lon2 - lon1)

    lat3 = np.arctan2(
        np.sin(lat1) + np.sin(lat2),
        np.sqrt((np.cos(lat1) + bx) ** 2 + by ** 2),
    )
    lon3 = lon1 + np.arctan2(by, np.cos(lat1) + bx)

    return np.degrees(lat3), np.degrees(lon3)


# ============================
# 2. FILTER NODES (SAFE)
# ============================
def find_nodes_between_places(places_df: pd.DataFrame, place1_id: int, place2_id: int):
    p1_rows = places_df[places_df["placeId"] == place1_id]
    p2_rows = places_df[places_df["placeId"] == place2_id]

    if p1_rows.empty or p2_rows.empty:
        return [place1_id, place2_id]

    p1 = p1_rows.iloc[0]
    p2 = p2_rows.iloc[0]

    coords = [p1["latitude"], p1["longitude"], p2["latitude"], p2["longitude"]]
    if any(pd.isna(v) for v in coords):
        return [place1_id, place2_id]

    lat1, lon1 = float(p1["latitude"]), float(p1["longitude"])
    lat2, lon2 = float(p2["latitude"]), float(p2["longitude"])

    distance = float(haversine_vectorized(lat1, lon1, lat2, lon2))
    if distance == 0.0:
        return [place1_id, place2_id]

    mid_lat, mid_lon = midpoint(lat1, lon1, lat2, lon2)
    radius = 1.2 * distance

    valid_coords = places_df.dropna(subset=["latitude", "longitude"]).copy()
    dists = haversine_vectorized(
        mid_lat,
        mid_lon,
        valid_coords["latitude"].to_numpy(dtype=float),
        valid_coords["longitude"].to_numpy(dtype=float),
    )
    nodes = valid_coords.loc[dists <= radius, "placeId"].astype(int).tolist()
    return nodes


# ============================
# 3. PLACE NAME RESOLVER
# ============================
def resolve_place(places_df: pd.DataFrame, query_name: str) -> dict:
    cleaned = " ".join(query_name.strip().upper().split())
    if not cleaned:
        raise HTTPException(status_code=400, detail="Empty place name.")

    # 1. Exact placeName match (e.g., HYDERABAD -> 5231, VIJAYAWADA -> 15881)
    exact = places_df[places_df["place_norm"] == cleaned]
    if not exact.empty:
        row = exact.iloc[0]
        return {
            "query": query_name,
            "placeId": int(row["placeId"]),
            "placeName": str(row["placeName"]).strip(),
            "match_type": "exact_placeName",
            "score": 100.0,
        }

    # 2. Exact district or mandalName match (prefer row whose placeName equals the query)
    for col in ("district_norm", "mandal_norm"):
        subset = places_df[places_df[col] == cleaned]
        if not subset.empty:
            same_name = subset[subset["place_norm"] == cleaned]
            row = same_name.iloc[0] if not same_name.empty else subset.iloc[0]
            return {
                "query": query_name,
                "placeId": int(row["placeId"]),
                "placeName": str(row["placeName"]).strip(),
                "match_type": f"exact_{col}",
                "score": 95.0,
            }

    # 3. Substring / token match on placeName
    contains = places_df[places_df["place_norm"].str.contains(cleaned, regex=False, na=False)]
    if not contains.empty:
        # Prefer shortest placeName (usually the main depot/city entry)
        ranked = contains.assign(_len=contains["place_norm"].str.len()).sort_values("_len")
        row = ranked.iloc[0]
        return {
            "query": query_name,
            "placeId": int(row["placeId"]),
            "placeName": str(row["placeName"]).strip(),
            "match_type": "contains_placeName",
            "score": 85.0,
        }

    # 4. Fuzzy fallback
    choices = places_df["place_norm"].tolist()
    if HAS_RAPIDFUZZ:
        best = process.extractOne(cleaned, choices, scorer=fuzz.WRatio)
        if best and best[1] >= 60:
            idx = best[2]
            row = places_df.iloc[idx]
            return {
                "query": query_name,
                "placeId": int(row["placeId"]),
                "placeName": str(row["placeName"]).strip(),
                "match_type": "fuzzy_rapidfuzz",
                "score": float(best[1]),
            }
    else:
        matches = difflib.get_close_matches(cleaned, choices, n=1, cutoff=0.6)
        if matches:
            row = places_df[places_df["place_norm"] == matches[0]].iloc[0]
            return {
                "query": query_name,
                "placeId": int(row["placeId"]),
                "placeName": str(row["placeName"]).strip(),
                "match_type": "fuzzy_difflib",
                "score": 75.0,
            }

    raise HTTPException(status_code=404, detail=f"Could not match place: {query_name}")


# ============================
# 4. EDGE PREPROCESSING
# ============================
def preprocess_edge(weight_data, base_date):
    df = pd.DataFrame(weight_data)
    if df.empty:
        return df

    df["serviceStartTime"] = pd.to_datetime(df["serviceStartTime"], format="%H:%M")
    df["serviceEndTime"] = pd.to_datetime(df["serviceEndTime"], format="%H:%M")

    today = base_date
    tomorrow = today + timedelta(days=1)

    df_today = df.copy()
    df_today["date"] = today

    df_tomorrow = df.copy()
    df_tomorrow["date"] = tomorrow

    df = pd.concat([df_today, df_tomorrow], ignore_index=True)

    df["start_datetime"] = pd.to_datetime(
        df["date"].astype(str) + " " + df["serviceStartTime"].dt.strftime("%H:%M")
    )
    df["end_datetime"] = pd.to_datetime(
        df["date"].astype(str) + " " + df["serviceEndTime"].dt.strftime("%H:%M")
    )
    df.loc[df["end_datetime"] < df["start_datetime"], "end_datetime"] += timedelta(days=1)

    return df.sort_values(by="start_datetime").reset_index(drop=True)


def build_edge_schedules(graph, base_date):
    edge_schedules = {}
    for u, v, data in graph.edges(data=True):
        try:
            df = preprocess_edge(data["weight"], base_date)
            if not df.empty:
                edge_schedules[(u, v)] = df
        except Exception:
            continue
    return edge_schedules


# ============================
# 5. TIME-DEPENDENT DIJKSTRA
# ============================
def time_dependent_dijkstra(graph, edge_schedules, source, target, start_time, buffer_minutes=30):
    heap = [(start_time, source, [])]
    best_time = {node: datetime.max for node in graph.nodes}
    best_time[source] = start_time
    visited = set()

    while heap:
        curr_time, node, path = heapq.heappop(heap)
        if node in visited:
            continue
        visited.add(node)

        if node == target:
            return curr_time, path

        for neighbor in graph.successors(node):
            if (node, neighbor) not in edge_schedules:
                continue

            df = edge_schedules[(node, neighbor)]
            earliest_board = curr_time + timedelta(minutes=buffer_minutes)

            idx = df["start_datetime"].searchsorted(earliest_board)
            if idx >= len(df):
                continue

            bus = df.iloc[idx]
            arrival_time = bus["end_datetime"]

            if arrival_time < best_time.get(neighbor, datetime.max):
                best_time[neighbor] = arrival_time
                step = {
                    "from": int(node),
                    "to": int(neighbor),
                    "bus": bus.to_dict(),
                }
                heapq.heappush(heap, (arrival_time, neighbor, path + [step]))

    return None, None


# ============================
# STARTUP DATA LOADING
# ============================
with open(CSV_PATH, "rb"):
    pass

PLACES_DF = pd.read_csv(CSV_PATH).drop(columns=["Unnamed: 0"], errors="ignore")
PLACES_DF["placeId"] = PLACES_DF["placeId"].astype(int)
PLACES_DF["place_norm"] = PLACES_DF["placeName"].fillna("").astype(str).str.strip().str.upper()
PLACES_DF["district_norm"] = PLACES_DF["district"].fillna("").astype(str).str.strip().str.upper()
PLACES_DF["mandal_norm"] = PLACES_DF["mandalName"].fillna("").astype(str).str.strip().str.upper()

with open(GRAPH_PATH, "rb") as f:
    GRAPH = pickle.load(f)


# ============================
# API ENDPOINTS
# ============================
@app.get("/route")
def route(source: int, target: int, buffer_minutes: int = 30):
    now = datetime.now()
    valid_nodes = set(find_nodes_between_places(PLACES_DF, source, target))
    valid_nodes.update([source, target])

    subgraph = GRAPH.subgraph(valid_nodes).copy()
    edge_schedules = build_edge_schedules(subgraph, now.date())

    arrival, path = time_dependent_dijkstra(
        subgraph,
        edge_schedules,
        source,
        target,
        start_time=now,
        buffer_minutes=buffer_minutes,
    )

    if not arrival:
        return {"error": "No route found"}

    cleaned_path = []
    for step in path:
        bus = {
            k: (int(v) if hasattr(v, "item") else str(v))
            for k, v in step["bus"].items()
        }
        cleaned_path.append({"from": step["from"], "to": step["to"], "bus": bus})

    return {
        "arrival_time": str(arrival),
        "best_path": cleaned_path,
        "all_possible_times": str(arrival),
        "all_possible_paths": cleaned_path,
    }


@app.get("/bus_summary")
def bus_summary(
    source_name: str = Query(..., min_length=1),
    target_name: str = Query(..., min_length=1),
    buffer_minutes: int = Query(30, ge=0, le=240),
):
    now = datetime.now()
    today = now.date()

    src = resolve_place(PLACES_DF, source_name)
    tgt = resolve_place(PLACES_DF, target_name)

    source_id = src["placeId"]
    target_id = tgt["placeId"]

    valid_nodes = set(find_nodes_between_places(PLACES_DF, source_id, target_id))
    valid_nodes.update([source_id, target_id])
    subgraph = GRAPH.subgraph(valid_nodes).copy()
    edge_schedules = build_edge_schedules(subgraph, today)

    # Next bus route via Dijkstra
    next_arrival, next_path = time_dependent_dijkstra(
        subgraph,
        edge_schedules,
        source_id,
        target_id,
        start_time=now,
        buffer_minutes=buffer_minutes,
    )

    next_bus_departure = None
    if next_path:
        first_bus = next_path[0]["bus"]
        next_bus_departure = str(first_bus.get("start_datetime"))

    # Direct edge stats (last bus of today + remaining departures + average frequency)
    direct_df = edge_schedules.get((source_id, target_id))
    last_bus_departure = None
    remaining_buses = []
    avg_frequency_minutes = None

    if direct_df is not None and not direct_df.empty:
        today_buses = direct_df[direct_df["date"] == today]
        if not today_buses.empty:
            last_bus_departure = str(today_buses.iloc[-1]["start_datetime"])

        earliest_board = now + timedelta(minutes=buffer_minutes)
        upcoming = direct_df[direct_df["start_datetime"] >= earliest_board]
        remaining_buses = [str(dt) for dt in upcoming["start_datetime"].tolist()]

        if len(upcoming) >= 2:
            diffs = upcoming["start_datetime"].diff().dropna().dt.total_seconds() / 60.0
            avg_frequency_minutes = round(float(diffs.mean()), 1)

    return {
        "as_of": now.isoformat(timespec="minutes"),
        "source": src,
        "target": tgt,
        "next_bus_departure": next_bus_departure,
        "next_bus_arrival": str(next_arrival) if next_arrival else None,
        "last_bus_departure_today": last_bus_departure,
        "remaining_direct_buses_count": len(remaining_buses),
        "avg_frequency_minutes_from_now": avg_frequency_minutes,
        "hops": len(next_path) if next_path else 0,
    }
