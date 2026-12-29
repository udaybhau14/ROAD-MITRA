export interface StopRecord {
  id: string;
  code?: string | null;
  name: string;
  normalizedName: string;
  description?: string | null;
  lat: number;
  lon: number;
  zoneId?: string | null;
  locationType?: number;
  parentStation?: string | null;
}

export interface RouteRecord {
  id: string;
  agencyId?: string | null;
  shortName?: string | null;
  longName: string;
  description?: string | null;
  routeType: number;
  category: string;
  color?: string | null;
  textColor?: string | null;
}

export interface CalendarRecord {
  serviceId: string;
  monday: boolean;
  tuesday: boolean;
  wednesday: boolean;
  thursday: boolean;
  friday: boolean;
  saturday: boolean;
  sunday: boolean;
  startDate: string; // YYYYMMDD or YYYY-MM-DD
  endDate: string;   // YYYYMMDD or YYYY-MM-DD
}

export interface CalendarDateRecord {
  serviceId: string;
  date: string; // YYYYMMDD
  exceptionType: number; // 1 added, 2 removed
}

export interface TripRecord {
  id: string;
  routeId: string;
  serviceId: string;
  headsign?: string | null;
  shortName?: string | null;
  directionId?: number | null;
  shapeId?: string | null;
}

export interface StopTimeRecord {
  tripId: string;
  stopId: string;
  stopSequence: number;
  arrivalTime: string | null;
  departureTime: string | null;
  arrivalSeconds: number | null;
  departureSeconds: number | null;
  stopHeadsign?: string | null;
  pickupType?: number;
  dropOffType?: number;
  timepoint?: number;
}

export interface ShapePoint {
  lat: number;
  lon: number;
  sequence: number;
}

export type DataFreshness = "LIVE" | "STALE" | "SCHEDULED" | "ESTIMATED" | "UNAVAILABLE";

export interface VehiclePositionRecord {
  vehicleId: string;
  vehicleLabel?: string | null;
  licensePlate?: string | null;
  tripId?: string | null;
  routeId?: string | null;
  routeName?: string | null;
  lat: number;
  lon: number;
  bearing?: number | null;
  speed?: number | null; // m/s or km/h normalized to km/h
  currentStopSeq?: number | null;
  currentStopId?: string | null;
  currentStopName?: string | null;
  nextStopId?: string | null;
  nextStopName?: string | null;
  destinationName?: string | null;
  currentStatus?: string | null;
  delaySeconds?: number | null;
  scheduleRelationship?: string | null;
  feedTimestamp: string; // ISO
  freshness: DataFreshness;
  source: "gtfs-rt" | "last-known";
  etaNextStopMinutes?: number | null;
}

export interface StopTimeUpdateRecord {
  stopSequence?: number;
  stopId?: string;
  arrivalDelay?: number;
  arrivalTime?: number; // epoch seconds
  departureDelay?: number;
  departureTime?: number; // epoch seconds
  scheduleRelationship?: string;
}

export interface TripUpdateRecord {
  tripId: string;
  routeId?: string | null;
  startDate?: string | null;
  delaySeconds: number;
  scheduleRelationship: string; // SCHEDULED, CANCELED, ADDED, UNSCHEDULED
  stopTimeUpdates: StopTimeUpdateRecord[];
  feedTimestamp: string; // ISO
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
  arrivalSeconds: number | null;
  departureSeconds: number | null;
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
  scheduledDeparture: string; // HH:MM:SS GTFS
  scheduledArrival: string;
  expectedDeparture: string; // Formatted HH:MM AM/PM
  expectedArrival: string;
  expectedDepartureIso: string;
  expectedArrivalIso: string;
  departureSeconds: number;
  arrivalSeconds: number;
  durationMinutes: number;
  minutesUntilDeparture: number | null;
  stopCount: number;
  mainStops: string[];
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

export type DatasetMode = "postgres" | "gtfs-memory" | "empty";

export interface DatasetSummaryDTO {
  mode: DatasetMode;
  loaded: boolean;
  sourceDescription: string;
  routesCount: number;
  stopsCount: number;
  tripsCount: number;
  stopTimesCount: number;
  shapesCount: number;
  loadedAt: string | null;
}
