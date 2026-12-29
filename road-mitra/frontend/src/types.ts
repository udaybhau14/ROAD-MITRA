export interface StopDTO {
  stop_id: string;
  stop_name: string;
  latitude: number;
  longitude: number;
  town?: string;
  data_source?: string;
  distance_km?: number;
  routes?: Array<{ route_id: string; route_name: string }>;
  upcoming_buses?: Array<{
    bus_id: string;
    bus_name: string;
    bus_type: string;
    route_name: string;
    scheduled_arrival: string;
    predicted_arrival: string;
    delay_minutes: number;
    simulation_status: string;
    eta_type: string;
  }>;
}

export interface PredictedEtaDTO {
  stop_id: string;
  stop_name: string;
  stop_sequence_index: number;
  latitude: number;
  longitude: number;
  scheduled_arrival: string;
  scheduled_departure: string;
  predicted_arrival: string;
  delay_minutes: number;
  delay_diff_minutes: number;
  remaining_distance_km: number;
  remaining_minutes: number;
  status: "PASSED" | "CURRENT" | "UPCOMING";
  eta_type: "SIMULATED" | "PREDICTED" | "SCHEDULED";
}

export interface BusSnapshotDTO {
  bus_id: string;
  bus_name: string;
  bus_type: string;
  route_id: string;
  route_name: string;
  departure_time: string;
  data_source: string;
  disclaimer: string;
  simulation_id: string;
  simulation_status: "IDLE" | "RUNNING" | "PAUSED" | "COMPLETED";
  simulation_time: string;
  simulation_time_min: number;
  current_stop_index: number;
  current_stop_name: string;
  segment_progress: number;
  is_at_stop: boolean;
  simulated_position: { lat: number; lon: number };
  bearing: number;
  speed_multiplier: number;
  traffic_mode: "NORMAL" | "SLOW" | "HEAVY_TRAFFIC" | "RANDOM";
  delay_minutes: number;
  remaining_distance_km: number;
  next_stop: PredictedEtaDTO | null;
  prediction_confidence: number;
  predicted_etas: PredictedEtaDTO[];
  updated_at: string;
  boarding_stop?: PredictedEtaDTO;
  alighting_stop?: PredictedEtaDTO;
  intermediate_stops?: PredictedEtaDTO[];
  journey_distance_km?: number;
  journey_duration_min?: number;
}

export interface RouteDTO {
  route_id: string;
  route_name: string;
  stop_sequence: string[];
  stops: StopDTO[];
  distance_between_stops: number[];
  total_distance_km: number;
  estimated_travel_time: number[];
  total_duration_min: number;
  data_source: string;
  buses?: BusSnapshotDTO[];
}

export interface NotificationDTO {
  id: string;
  kind: string;
  title: string;
  message: string;
  bus_id?: string | null;
  timestamp: string;
  read: boolean;
}

export interface AlternativeBusDTO {
  bus_id: string;
  bus_name: string;
  bus_type: string;
  route_name: string;
  departure_time: string;
  estimated_arrival: string;
  delay_minutes: number;
  transfers: number;
  simulation_status: string;
  data_source: string;
}

export interface SearchLogDTO {
  id: number;
  source: string;
  destination: string;
  results_count: number;
  created_at: string;
}
