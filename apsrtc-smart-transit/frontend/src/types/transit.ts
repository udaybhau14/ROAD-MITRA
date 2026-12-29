export type DataFreshness = "LIVE" | "STALE" | "SCHEDULED" | "ESTIMATED" | "UNAVAILABLE";

export interface StopDTO {
  id: string;
  code?: string | null;
  name: string;
  normalizedName: string;
  lat: number;
  lon: number;
  distanceKm?: number;
  tripCount?: number;
  upcomingDepartures?: Array<{
    tripId: string;
    routeId: string;
    serviceName: string;
    category: string;
    headsign: string | null;
    departure: string;
    minutesUntil: number;
  }>;
}

export interface RouteDTO {
  id: string;
  shortName?: string | null;
  longName: string;
  category: string;
  color?: string | null;
  routeType?: number;
}

export interface IntermediateStopDTO {
  stopId: string;
  stopName: string;
  stopSequence: number;
  lat: number;
  lon: number;
  scheduledArrival: string | null;
  scheduledDeparture: string | null;
  expectedArrival: string | null;
  expectedDeparture: string | null;
  delaySeconds: number | null;
  timepoint: number;
}

export interface JourneyServiceDTO {
  tripId: string;
  routeId: string;
  serviceNumber: string | null;
  serviceName: string;
  category: string;
  originStop: { id: string; name: string; lat: number; lon: number };
  destinationStop: { id: string; name: string; lat: number; lon: number };
  boardingStop: { id: string; name: string; sequence: number; lat: number; lon: number };
  alightingStop: { id: string; name: string; sequence: number; lat: number; lon: number };
  scheduledDeparture: string;
  scheduledArrival: string;
  expectedDeparture: string;
  expectedArrival: string;
  durationMinutes: number;
  minutesUntilDeparture: number | null;
  stopCount: number;
  mainStops?: string[];
  intermediateStops: IntermediateStopDTO[];
  status: "SCHEDULED" | "ON_TIME" | "DELAYED" | "CANCELLED";
  freshness: DataFreshness;
  delayMinutes: number | null;
  liveTrackingAvailable: boolean;
  vehicleId?: string | null;
  vehicleLabel?: string | null;
  currentLocation?: { lat: number; lon: number; label: string | null } | null;
  lastUpdated?: string | null;
  direct: boolean;
}

export interface JourneySearchResponse {
  ok: boolean;
  query: {
    from: string;
    to: string;
    date: string;
    gtfsDate: string;
    timePreference?: string;
  };
  originMatches: Array<{ id: string; name: string }>;
  destinationMatches: Array<{ id: string; name: string }>;
  services: JourneyServiceDTO[];
  totalMatched: number;
  message: string | null;
}

export interface VehiclePositionDTO {
  vehicleId: string;
  vehicleLabel?: string | null;
  licensePlate?: string | null;
  tripId?: string | null;
  routeId?: string | null;
  routeName?: string | null;
  lat: number;
  lon: number;
  bearing?: number | null;
  speed?: number | null;
  currentStopSeq?: number | null;
  currentStopId?: string | null;
  currentStopName?: string | null;
  nextStopId?: string | null;
  nextStopName?: string | null;
  destinationName?: string | null;
  currentStatus?: string | null;
  delaySeconds?: number | null;
  feedTimestamp: string;
  freshness: DataFreshness;
  source: "gtfs-rt" | "last-known";
  etaNextStopMinutes?: number | null;
}

export interface FeedStatusDTO {
  enabled: boolean;
  healthy: boolean;
  status: "LIVE" | "STALE" | "UNAVAILABLE";
  lastPollAt: string | null;
  lastSuccessAt: string | null;
  feedTimestamp: string | null;
  ageSeconds: number | null;
  activeVehicles: number;
  matchedTrips: number;
  tripUpdatesCount: number;
  sourceUrl: string;
  error: string | null;
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  timestamp: string;
  dataset: {
    mode: "postgres" | "gtfs-memory" | "empty";
    loaded: boolean;
    sourceDescription: string;
    routesCount: number;
    stopsCount: number;
    tripsCount: number;
    stopTimesCount: number;
    shapesCount: number;
    loadedAt: string | null;
  };
  realtime: FeedStatusDTO;
  assistant: {
    openaiConfigured: boolean;
    supportedLanguages: string[];
  };
  popularSuggestions: Array<{ from: string; to: string }>;
}

export interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  language: "en" | "te";
  ttsLang?: string;
  intent?: string;
  mode?: "openai" | "deterministic-fallback";
  toolsUsed?: string[];
  timestamp: string;
  viaVoice?: boolean;
}
