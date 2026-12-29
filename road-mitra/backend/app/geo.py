"""Geographic utilities for Road Mitra (Haversine, bearing, polyline interpolation)."""
import math
from typing import Tuple


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance in kilometers between two coordinates."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.asin(math.sqrt(min(1.0, max(0.0, a))))


def interpolate_point(
    lat1: float, lon1: float, lat2: float, lon2: float, fraction: float
) -> Tuple[float, float]:
    """Linearly interpolate a position along the segment between two stops."""
    f = max(0.0, min(1.0, fraction))
    return (lat1 + (lat2 - lat1) * f, lon1 + (lon2 - lon1) * f)


def calculate_bearing(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Return initial compass bearing in degrees [0, 360)."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    y = math.sin(dl) * math.cos(p2)
    x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(y, x)) + 360.0) % 360.0


def format_minutes_hhmm(minutes_from_midnight: float) -> str:
    """Convert minutes since midnight (e.g., 450 -> '07:30 AM')."""
    total = int(round(minutes_from_midnight)) % (24 * 60)
    hour24 = total // 60
    minute = total % 60
    period = "PM" if hour24 >= 12 else "AM"
    hour12 = hour24 % 12 or 12
    return f"{hour12:02d}:{minute:02d} {period}"


def parse_hhmm_to_minutes(time_str: str) -> int:
    """Parse '07:30', '07:30 AM', or '14:15' into minutes since midnight."""
    cleaned = time_str.strip().upper()
    is_pm = cleaned.endswith("PM")
    is_am = cleaned.endswith("AM")
    core = cleaned.replace("AM", "").replace("PM", "").strip()
    parts = core.split(":")
    h = int(parts[0])
    m = int(parts[1]) if len(parts) > 1 else 0
    if is_pm and h != 12:
        h += 12
    if is_am and h == 12:
        h = 0
    return h * 60 + m
