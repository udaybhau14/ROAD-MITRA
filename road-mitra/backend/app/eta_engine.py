"""Modular Dynamic ETA Prediction Engine using NumPy.

Formula:
    Predicted ETA = Current Simulation Time
                    + Estimated Remaining Travel Time
                    + Expected Stop Delays

Designed with a clean interface so a trained Scikit-learn regressor can replace
`_predict_segment_delay()` later without changing callers.
"""
from typing import Any, Dict, List
import numpy as np

from .geo import format_minutes_hhmm, parse_hhmm_to_minutes

TRAFFIC_FACTORS: Dict[str, Dict[str, float]] = {
    "NORMAL": {"speed_factor": 1.0, "delay_per_seg": 0.0, "confidence": 0.90},
    "SLOW": {"speed_factor": 0.78, "delay_per_seg": 1.5, "confidence": 0.80},
    "HEAVY_TRAFFIC": {"speed_factor": 0.56, "delay_per_seg": 3.5, "confidence": 0.68},
    "RANDOM": {"speed_factor": 0.86, "delay_per_seg": 1.0, "confidence": 0.75},
}


class DynamicETAPredictor:
    """Computes scheduled vs predicted ETAs for all stops on a bus trip."""

    def predict_stop_etas(
        self,
        stops_info: List[Dict[str, Any]],
        distances_km: List[float],
        base_travel_times_min: List[float],
        current_stop_index: int,
        segment_progress: float,
        simulation_time_min: float,
        accumulated_delay_min: float,
        stop_wait_min: float,
        traffic_mode: str = "NORMAL",
        max_random_delay_min: float = 0.0,
    ) -> Dict[str, Any]:
        profile = TRAFFIC_FACTORS.get(traffic_mode.upper(), TRAFFIC_FACTORS["NORMAL"])
        speed_factor = profile["speed_factor"]
        extra_per_seg = profile["delay_per_seg"]

        # Vectorize remaining segment travel times with NumPy
        n_segs = len(distances_km)
        base_arr = np.array(base_travel_times_min, dtype=np.float64) if base_travel_times_min else np.zeros(0)
        adj_arr = np.maximum(1.0, base_arr / speed_factor) + extra_per_seg

        # Estimate confidence inversely proportional to accumulated delay & remaining segments
        remaining_segs = max(0, n_segs - current_stop_index)
        confidence = float(
            np.clip(
                profile["confidence"] - min(0.22, accumulated_delay_min * 0.008) - remaining_segs * 0.015,
                0.45,
                0.96,
            )
        )

        # Rolling prediction from current simulation clock forward
        cursor_min = simulation_time_min
        predicted_list: List[Dict[str, Any]] = []
        total_remaining_km = 0.0

        for idx, stop in enumerate(stops_info):
            sched_arr = stop["scheduled_arrival"]
            sched_dep = stop["scheduled_departure"]
            sched_arr_min = parse_hhmm_to_minutes(sched_arr)

            if idx < current_stop_index:
                status = "PASSED"
                pred_min = sched_arr_min + accumulated_delay_min
                eta_type = "SIMULATED"
                rem_km = 0.0
                rem_min = 0.0
            elif idx == current_stop_index:
                status = "CURRENT" if segment_progress < 0.05 else "PASSED"
                pred_min = simulation_time_min if segment_progress < 0.05 else sched_arr_min + accumulated_delay_min
                eta_type = "SIMULATED"
                rem_km = 0.0
                rem_min = 0.0
            else:
                if idx == current_stop_index + 1 and current_stop_index < n_segs:
                    rem_frac = max(0.0, 1.0 - segment_progress)
                    seg_km = distances_km[current_stop_index] * rem_frac
                    seg_time = float(adj_arr[current_stop_index]) * rem_frac
                    cursor_min += seg_time
                    total_remaining_km += seg_km
                else:
                    seg_idx = idx - 1
                    seg_km = distances_km[seg_idx] if seg_idx < n_segs else 0.0
                    seg_time = float(adj_arr[seg_idx]) if seg_idx < len(adj_arr) else 0.0
                    # Include waiting time at previous intermediate stop
                    cursor_min += stop_wait_min + seg_time
                    total_remaining_km += seg_km

                if max_random_delay_min > 0:
                    cursor_min += round(float(max_random_delay_min) * 0.15, 1)

                pred_min = cursor_min
                status = "UPCOMING"
                eta_type = "PREDICTED"
                rem_km = round(total_remaining_km, 2)
                rem_min = round(max(0.0, pred_min - simulation_time_min), 1)

            delay_diff = round(pred_min - sched_arr_min, 1)
            predicted_list.append(
                {
                    "stop_id": stop["stop_id"],
                    "stop_name": stop["stop_name"],
                    "stop_sequence_index": idx,
                    "latitude": stop["latitude"],
                    "longitude": stop["longitude"],
                    "scheduled_arrival": sched_arr,
                    "scheduled_departure": sched_dep,
                    "predicted_arrival": format_minutes_hhmm(pred_min),
                    "delay_minutes": max(0.0, delay_diff),
                    "delay_diff_minutes": delay_diff,
                    "remaining_distance_km": rem_km,
                    "remaining_minutes": rem_min,
                    "status": status,
                    "eta_type": eta_type,
                }
            )

        # Next stop & overall delay
        next_stop = next((p for p in predicted_list if p["status"] == "UPCOMING"), None)
        final_delay = predicted_list[-1]["delay_minutes"] if predicted_list else accumulated_delay_min

        return {
            "predicted_etas": predicted_list,
            "next_stop": next_stop,
            "remaining_distance_km": round(total_remaining_km, 2),
            "accumulated_delay_minutes": round(max(accumulated_delay_min, final_delay), 1),
            "prediction_confidence": round(confidence, 2),
            "traffic_mode": traffic_mode.upper(),
            "data_label": "PREDICTED ETA (SIMULATED DATA – NOT ACTUAL GPS)",
        }
