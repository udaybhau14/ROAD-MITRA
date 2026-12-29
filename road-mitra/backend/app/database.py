"""SQLAlchemy ORM database layer for Road Mitra (SQLite default; Firestore-compatible schema)."""
from datetime import datetime
from sqlalchemy import (
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    create_engine,
)
from sqlalchemy.orm import declarative_base, sessionmaker

from . import DATABASE_URL

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
Base = declarative_base()


class BusStop(Base):
    __tablename__ = "bus_stops"

    stop_id = Column(String, primary_key=True, index=True)
    stop_name = Column(String, nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    town = Column(String, nullable=True)
    data_source = Column(String, default="DEMO_VERIFIED_COORDS")


class RouteModel(Base):
    __tablename__ = "routes"

    route_id = Column(String, primary_key=True, index=True)
    route_name = Column(String, nullable=False)
    stop_sequence = Column(JSON, nullable=False)          # list[stop_id]
    distance_between_stops = Column(JSON, nullable=False) # list[float km]
    estimated_travel_time = Column(JSON, nullable=False)  # list[float minutes]
    data_source = Column(String, default="SAMPLE_DEMO_DATA")


class BusModel(Base):
    __tablename__ = "buses"

    bus_id = Column(String, primary_key=True, index=True)
    bus_name = Column(String, nullable=False)
    bus_type = Column(String, default="Express")
    route_id = Column(String, ForeignKey("routes.route_id"), nullable=False)
    start_stop = Column(String, ForeignKey("bus_stops.stop_id"), nullable=False)
    destination_stop = Column(String, ForeignKey("bus_stops.stop_id"), nullable=False)
    departure_time = Column(String, nullable=False)       # e.g., "07:30 AM"
    avg_speed_kmh = Column(Float, default=38.0)
    stop_wait_minutes = Column(Float, default=2.0)
    status = Column(String, default="SCHEDULED")          # SCHEDULED | RUNNING | PAUSED | DELAYED | COMPLETED
    data_source = Column(String, default="SAMPLE_DEMO_DATA")


class TimetableEntry(Base):
    __tablename__ = "timetable"

    id = Column(Integer, primary_key=True, autoincrement=True)
    bus_id = Column(String, ForeignKey("buses.bus_id"), nullable=False, index=True)
    stop_id = Column(String, ForeignKey("bus_stops.stop_id"), nullable=False, index=True)
    stop_sequence_index = Column(Integer, nullable=False)
    scheduled_arrival = Column(String, nullable=False)
    scheduled_departure = Column(String, nullable=False)


class SimulationStateModel(Base):
    __tablename__ = "simulations"

    simulation_id = Column(String, primary_key=True, index=True)
    bus_id = Column(String, ForeignKey("buses.bus_id"), nullable=False, unique=True)
    current_stop_index = Column(Integer, default=0)
    segment_progress = Column(Float, default=0.0)
    simulated_lat = Column(Float, nullable=False)
    simulated_lon = Column(Float, nullable=False)
    simulation_time_min = Column(Float, nullable=False)
    delay_minutes = Column(Float, default=0.0)
    speed_multiplier = Column(Float, default=10.0)
    traffic_mode = Column(String, default="NORMAL")       # NORMAL | SLOW | HEAVY_TRAFFIC | RANDOM
    predicted_etas = Column(JSON, default=list)
    simulation_status = Column(String, default="IDLE")    # IDLE | RUNNING | PAUSED | COMPLETED
    is_at_stop = Column(Integer, default=0)
    stop_wait_remaining = Column(Float, default=0.0)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class SearchLog(Base):
    __tablename__ = "search_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    source = Column(String, nullable=False)
    destination = Column(String, nullable=False)
    results_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)


def init_db():
    Base.metadata.create_all(bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
