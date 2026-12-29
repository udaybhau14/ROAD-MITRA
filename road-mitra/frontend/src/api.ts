import type {
  AlternativeBusDTO,
  BusSnapshotDTO,
  NotificationDTO,
  RouteDTO,
  SearchLogDTO,
  StopDTO,
} from "./types";

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") || "http://localhost:8001";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { detail?: string }).detail || `HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  health: () =>
    req<{
      ok: boolean;
      disclaimer: string;
      counts: { stops: number; routes: number; buses: number; running_simulations: number };
      max_random_delay_min: number;
    }>("/api/health"),

  stops: () => req<{ ok: boolean; data: StopDTO[] }>("/api/stops"),

  nearbyStops: (lat: number, lon: number, radiusKm = 60, destination?: string) => {
    const sp = new URLSearchParams({ lat: String(lat), lon: String(lon), radius_km: String(radiusKm) });
    if (destination) sp.set("destination", destination);
    return req<{ ok: boolean; count: number; data: StopDTO[] }>(`/api/stops/nearby?${sp.toString()}`);
  },

  routes: () => req<{ ok: boolean; data: RouteDTO[] }>("/api/routes"),
  routeDetail: (routeId: string) => req<{ ok: boolean; data: RouteDTO }>(`/api/routes/${encodeURIComponent(routeId)}`),

  buses: () => req<{ ok: boolean; data: BusSnapshotDTO[] }>("/api/buses"),
  busDetail: (busId: string) => req<{ ok: boolean; data: BusSnapshotDTO }>(`/api/buses/${encodeURIComponent(busId)}`),
  alternatives: (busId: string) =>
    req<{ ok: boolean; data: AlternativeBusDTO[] }>(`/api/buses/${encodeURIComponent(busId)}/alternatives`),

  searchBuses: (source: string, destination: string) =>
    req<{ ok: boolean; count: number; data: BusSnapshotDTO[] }>(
      `/api/buses/search?source=${encodeURIComponent(source)}&destination=${encodeURIComponent(destination)}`,
    ),

  controlSimulation: (
    busId: string,
    body: {
      action: "START" | "PAUSE" | "RESUME" | "RESET" | "UPDATE" | "DELAY";
      speed_multiplier?: number;
      traffic_mode?: "NORMAL" | "SLOW" | "HEAVY_TRAFFIC" | "RANDOM";
      inject_delay_minutes?: number;
    },
  ) =>
    req<{ ok: boolean; data: BusSnapshotDTO }>(`/api/simulations/${encodeURIComponent(busId)}/control`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  notifications: () => req<{ ok: boolean; unread_count: number; data: NotificationDTO[] }>("/api/notifications"),
  markNotificationsRead: () => req<{ ok: boolean }>("/api/notifications/read-all", { method: "POST" }),

  adminAddStop: (body: { stop_id: string; stop_name: string; latitude: number; longitude: number; town?: string }) =>
    req("/api/admin/stops", { method: "POST", body: JSON.stringify(body) }),
  adminAddRoute: (body: {
    route_id: string;
    route_name: string;
    stop_sequence: string[];
    estimated_travel_time: number[];
  }) => req("/api/admin/routes", { method: "POST", body: JSON.stringify(body) }),
  adminAddBus: (body: {
    bus_id: string;
    bus_name: string;
    bus_type: string;
    route_id: string;
    departure_time: string;
    avg_speed_kmh: number;
    stop_wait_minutes: number;
  }) => req("/api/admin/buses", { method: "POST", body: JSON.stringify(body) }),
  adminDelayConfig: (maxRandomDelayMin: number) =>
    req("/api/admin/delay-config", {
      method: "POST",
      body: JSON.stringify({ max_random_delay_min: maxRandomDelayMin }),
    }),
  adminSearches: () => req<{ ok: boolean; data: SearchLogDTO[] }>("/api/admin/searches"),

  // ── Visakhapatnam Smart Bus Network ─────────────────────────────────────────
  vizagOverview: () =>
    req<{
      ok: boolean;
      total_stations: number;
      major_hubs: number;
      total_routes: number;
      reference_routes: number;
      cataloged_routes: number;
      schedule_policy: string;
    }>("/api/vizag/overview"),
  vizagStations: (q?: string, hubsOnly = false) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (hubsOnly) sp.set("hubs_only", "true");
    return req<{ ok: boolean; count: number; data: VizagStationDTO[] }>(`/api/vizag/stations?${sp.toString()}`);
  },
  vizagNearbyStations: (lat: number, lon: number, limit = 8) =>
    req<{ ok: boolean; count: number; data: VizagStationDTO[] }>(`/api/vizag/stations/nearby?lat=${lat}&lon=${lon}&limit=${limit}`),
  vizagRoutes: (q?: string, serviceType?: string) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (serviceType) sp.set("service_type", serviceType);
    return req<{ ok: boolean; count: number; data: VizagRouteSummaryDTO[] }>(`/api/vizag/routes?${sp.toString()}`);
  },
  vizagRouteDetail: (routeNumber: string, direction: "forward" | "return" = "forward") =>
    req<{ ok: boolean; data: VizagRouteDetailDTO }>(`/api/vizag/routes/${encodeURIComponent(routeNumber)}?direction=${direction}`),
  vizagPlan: (origin: string, destination: string) =>
    req<{
      ok: boolean;
      direct_count: number;
      direct_routes: VizagPlanDirectDTO[];
      transfer_routes: VizagPlanTransferDTO[];
      message?: string | null;
    }>(`/api/vizag/plan?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}`),
  vizagTimetable: (routeNumber: string) =>
    req<{
      ok: boolean;
      route_number: string;
      route_name: string;
      first_departure: string;
      last_departure: string;
      frequency_minutes: string;
      weekday_weekend_note: string;
      verification_status: string;
      gtfs_cross_reference: Array<{ id: string; longName: string; category: string }>;
    }>(`/api/vizag/timetables/${encodeURIComponent(routeNumber)}`),
};

export interface VizagStationDTO {
  id: string;
  name: string;
  lat: number;
  lon: number;
  landmarks: string[];
  facilities: string[];
  is_hub: boolean;
  connecting_routes: string[];
  route_count?: number;
  distance_km?: number;
  walking_distance_km?: number;
  walking_minutes?: number;
  reachable_destinations?: string[];
  next_scheduled_bus?: string;
}

export interface VizagRouteSummaryDTO {
  route_number: string;
  service_type: string;
  route_name: string;
  origin: string;
  destination: string;
  total_stops: number;
  verification_status: string;
  schedule_status: string;
}

export interface VizagStopStepDTO {
  stop_id: string;
  stop_name: string;
  stop_sequence: number;
  latitude: number;
  longitude: number;
  landmarks: string[];
  facilities: string[];
  is_interchange: boolean;
  connecting_routes: string[];
  leg_distance_km: number;
  scheduled_arrival: string;
  scheduled_departure: string;
}

export interface VizagRouteDetailDTO {
  route_number: string;
  service_type: string;
  route_name: string;
  direction: "FORWARD" | "RETURN";
  origin: string;
  destination: string;
  total_stops: number;
  total_distance_km: number;
  estimated_duration_min: number;
  verification_status: string;
  schedule_status: string;
  source_note: string;
  stops: VizagStopStepDTO[];
}

export interface VizagPlanDirectDTO {
  route_number: string;
  service_type: string;
  direction: "FORWARD" | "RETURN";
  boarding_stop: string;
  alighting_stop: string;
  stops_count: number;
  intermediate_stops: VizagStopStepDTO[];
  distance_km: number;
  estimated_duration_min: number;
  verification_status: string;
  next_scheduled_departure: string;
}

export interface VizagPlanTransferDTO {
  first_bus: string;
  second_bus: string;
  interchange_station: string;
  boarding_stop: string;
  alighting_stop: string;
  schedule_status: string;
}
