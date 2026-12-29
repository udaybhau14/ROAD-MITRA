"""Unit tests for Road Mitra Dynamic ETA Prediction & Simulation logic."""
from app.eta_engine import DynamicETAPredictor
from app.geo import haversine_km, interpolate_point, format_minutes_hhmm, parse_hhmm_to_minutes


def test_eluru_nuzvid_dynamic_eta_with_delay():
    predictor = DynamicETAPredictor()
    stops = [
        {"stop_id": "ELR", "stop_name": "Eluru Old Bus Stand", "latitude": 16.7107, "longitude": 81.0952, "scheduled_arrival": "07:30 AM", "scheduled_departure": "07:30 AM"},
        {"stop_id": "TGM", "stop_name": "Taripalli Gudimala", "latitude": 16.7845, "longitude": 80.9612, "scheduled_arrival": "08:00 AM", "scheduled_departure": "08:02 AM"},
        {"stop_id": "NZV", "stop_name": "Nuzvid Bus Stand", "latitude": 16.7875, "longitude": 80.8465, "scheduled_arrival": "08:30 AM", "scheduled_departure": "08:30 AM"},
    ]
    dists = [
        haversine_km(16.7107, 81.0952, 16.7845, 80.9612),
        haversine_km(16.7845, 80.9612, 16.7875, 80.8465),
    ]
    normal = predictor.predict_stop_etas(
        stops_info=stops,
        distances_km=dists,
        base_travel_times_min=[28.0, 28.0],
        current_stop_index=0,
        segment_progress=0.0,
        simulation_time_min=parse_hhmm_to_minutes("07:30 AM"),
        accumulated_delay_min=0.0,
        stop_wait_min=2.0,
        traffic_mode="NORMAL",
    )
    delayed = predictor.predict_stop_etas(
        stops_info=stops,
        distances_km=dists,
        base_travel_times_min=[28.0, 28.0],
        current_stop_index=0,
        segment_progress=0.0,
        simulation_time_min=parse_hhmm_to_minutes("07:40 AM"),
        accumulated_delay_min=10.0,
        stop_wait_min=2.0,
        traffic_mode="HEAVY_TRAFFIC",
    )

    assert normal["predicted_etas"][-1]["predicted_arrival"] == "08:28 AM"
    assert delayed["accumulated_delay_minutes"] > normal["accumulated_delay_minutes"]
    assert delayed["prediction_confidence"] < normal["prediction_confidence"]


def test_interpolation_and_time_helpers():
    lat, lon = interpolate_point(16.0, 80.0, 17.0, 81.0, 0.5)
    assert round(lat, 2) == 16.5 and round(lon, 2) == 80.5
    assert format_minutes_hhmm(450) == "07:30 AM"
    assert parse_hhmm_to_minutes("08:30 AM") == 510
