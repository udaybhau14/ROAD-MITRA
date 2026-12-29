"""Pydantic schemas for Road Mitra API."""
from typing import List, Optional
from pydantic import BaseModel, Field


class StopCreate(BaseModel):
    stop_id: str = Field(..., min_length=2, max_length=20)
    stop_name: str = Field(..., min_length=2, max_length=120)
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    town: Optional[str] = None


class RouteCreate(BaseModel):
    route_id: str = Field(..., min_length=2, max_length=30)
    route_name: str = Field(..., min_length=3, max_length=160)
    stop_sequence: List[str] = Field(..., min_length=2)
    estimated_travel_time: List[float] = Field(..., min_length=1)


class BusCreate(BaseModel):
    bus_id: str = Field(..., min_length=2, max_length=30)
    bus_name: str = Field(..., min_length=2, max_length=120)
    bus_type: str = "Express"
    route_id: str
    departure_time: str = "07:30 AM"
    avg_speed_kmh: float = Field(36.0, gt=5, le=120)
    stop_wait_minutes: float = Field(2.0, ge=0, le=15)


class BusUpdate(BaseModel):
    bus_name: Optional[str] = None
    bus_type: Optional[str] = None
    departure_time: Optional[str] = None
    avg_speed_kmh: Optional[float] = None
    stop_wait_minutes: Optional[float] = None


class SimulationControlRequest(BaseModel):
    action: str = Field(..., pattern="^(START|PAUSE|RESUME|RESET|UPDATE|DELAY)$")
    speed_multiplier: Optional[float] = Field(None, ge=1.0, le=120.0)
    traffic_mode: Optional[str] = Field(None, pattern="^(NORMAL|SLOW|HEAVY_TRAFFIC|RANDOM)$")
    inject_delay_minutes: Optional[float] = Field(None, ge=0.0, le=120.0)


class DelayConfigRequest(BaseModel):
    max_random_delay_min: float = Field(..., ge=0.0, le=30.0)
