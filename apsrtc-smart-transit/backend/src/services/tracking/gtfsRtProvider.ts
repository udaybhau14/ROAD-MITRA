import GtfsRealtimeBindings from "gtfs-realtime-bindings";
import { env } from "../../config/env.js";
import { StopTimeUpdateRecord, TripUpdateRecord, VehiclePositionRecord } from "../../types/transit.js";
import { logWarn } from "../../utils/logger.js";

interface GtfsRtJsonFeed {
  header?: {
    gtfs_realtime_version?: string;
    timestamp?: number | string;
  };
  entity?: Array<{
    id?: string;
    vehicle?: {
      trip?: {
        trip_id?: string;
        tripId?: string;
        route_id?: string;
        routeId?: string;
        schedule_relationship?: string;
        scheduleRelationship?: string;
      };
      vehicle?: {
        id?: string;
        label?: string;
        license_plate?: string;
        licensePlate?: string;
      };
      position?: {
        latitude?: number;
        longitude?: number;
        bearing?: number;
        speed?: number;
      };
      current_stop_sequence?: number;
      currentStopSequence?: number;
      stop_id?: string;
      stopId?: string;
      current_status?: string;
      currentStatus?: string;
      timestamp?: number | string;
    };
    trip_update?: GtfsRtTripUpdateJson;
    tripUpdate?: GtfsRtTripUpdateJson;
  }>;
}

interface GtfsRtTripUpdateJson {
  trip?: {
    trip_id?: string;
    tripId?: string;
    route_id?: string;
    routeId?: string;
    start_date?: string;
    startDate?: string;
    schedule_relationship?: string;
    scheduleRelationship?: string;
  };
  delay?: number;
  timestamp?: number | string;
  stop_time_update?: Array<{
    stop_sequence?: number;
    stopSequence?: number;
    stop_id?: string;
    stopId?: string;
    arrival?: { delay?: number; time?: number | string };
    departure?: { delay?: number; time?: number | string };
    schedule_relationship?: string;
    scheduleRelationship?: string;
  }>;
  stopTimeUpdate?: Array<{
    stop_sequence?: number;
    stopSequence?: number;
    stop_id?: string;
    stopId?: string;
    arrival?: { delay?: number; time?: number | string };
    departure?: { delay?: number; time?: number | string };
    schedule_relationship?: string;
    scheduleRelationship?: string;
  }>;
}

function toEpochSeconds(val: number | string | undefined | null): number | null {
  if (val === undefined || val === null) return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n > 1e12 ? Math.floor(n / 1000) : Math.floor(n);
}

/**
 * Fetches GTFS-Realtime feeds (JSON or Protocol Buffers) from reclaimchennai/apsrtc
 * or any configured GTFS-RT provider URL.
 */
export async function fetchVehiclePositionsFeed(url = env.GTFS_REALTIME_SOURCE): Promise<{
  positions: VehiclePositionRecord[];
  feedTimestampIso: string | null;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`VehiclePositions HTTP ${res.status}`);
    }

    const isProtobuf = url.toLowerCase().endsWith(".pb") || (res.headers.get("content-type") ?? "").includes("protobuf");
    let entities: NonNullable<GtfsRtJsonFeed["entity"]> = [];
    let headerTs: number | null = null;

    if (isProtobuf) {
      const buffer = new Uint8Array(await res.arrayBuffer());
      const message = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(buffer);
      const obj = GtfsRealtimeBindings.transit_realtime.FeedMessage.toObject(message, {
        longs: Number,
        enums: String,
      }) as GtfsRtJsonFeed;
      entities = obj.entity ?? [];
      headerTs = toEpochSeconds(obj.header?.timestamp);
    } else {
      const json = (await res.json()) as GtfsRtJsonFeed;
      entities = json.entity ?? [];
      headerTs = toEpochSeconds(json.header?.timestamp);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const maxStale = env.GTFS_RT_MAX_STALE_SECONDS;
    const positions: VehiclePositionRecord[] = [];

    for (const ent of entities) {
      const v = ent.vehicle;
      const lat = v?.position?.latitude;
      const lon = v?.position?.longitude;
      if (!v || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const tsSec = toEpochSeconds(v.timestamp) ?? headerTs ?? nowSec;
      const age = Math.max(0, nowSec - tsSec);
      const freshness = age <= maxStale ? "LIVE" : "STALE";
      const rawSpeed = v.position?.speed;
      // GTFS-RT speed is m/s; convert to km/h
      const speedKmh = Number.isFinite(rawSpeed) ? Math.round((rawSpeed as number) * 3.6 * 10) / 10 : null;

      positions.push({
        vehicleId: v.vehicle?.id || ent.id || `veh-${positions.length}`,
        vehicleLabel: v.vehicle?.label || v.vehicle?.id || null,
        licensePlate: v.vehicle?.license_plate || v.vehicle?.licensePlate || null,
        tripId: v.trip?.trip_id || v.trip?.tripId || null,
        routeId: v.trip?.route_id || v.trip?.routeId || null,
        lat: lat as number,
        lon: lon as number,
        bearing: Number.isFinite(v.position?.bearing) ? (v.position!.bearing as number) : null,
        speed: speedKmh,
        currentStopSeq: v.current_stop_sequence ?? v.currentStopSequence ?? null,
        currentStopId: v.stop_id || v.stopId || null,
        currentStatus: v.current_status || v.currentStatus || null,
        scheduleRelationship: v.trip?.schedule_relationship || v.trip?.scheduleRelationship || null,
        feedTimestamp: new Date(tsSec * 1000).toISOString(),
        freshness,
        source: freshness === "LIVE" ? "gtfs-rt" : "last-known",
      });
    }

    return {
      positions,
      feedTimestampIso: headerTs ? new Date(headerTs * 1000).toISOString() : null,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchTripUpdatesFeed(url = env.GTFS_RT_TRIP_UPDATES_URL): Promise<TripUpdateRecord[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`TripUpdates HTTP ${res.status}`);
    }

    const isProtobuf = url.toLowerCase().endsWith(".pb") || (res.headers.get("content-type") ?? "").includes("protobuf");
    let entities: NonNullable<GtfsRtJsonFeed["entity"]> = [];
    let headerTs: number | null = null;

    if (isProtobuf) {
      const buffer = new Uint8Array(await res.arrayBuffer());
      const message = GtfsRealtimeBindings.transit_realtime.FeedMessage.decode(buffer);
      const obj = GtfsRealtimeBindings.transit_realtime.FeedMessage.toObject(message, {
        longs: Number,
        enums: String,
      }) as GtfsRtJsonFeed;
      entities = obj.entity ?? [];
      headerTs = toEpochSeconds(obj.header?.timestamp);
    } else {
      const json = (await res.json()) as GtfsRtJsonFeed;
      entities = json.entity ?? [];
      headerTs = toEpochSeconds(json.header?.timestamp);
    }

    const updates: TripUpdateRecord[] = [];
    for (const ent of entities) {
      const tu = ent.trip_update ?? ent.tripUpdate;
      const tripId = tu?.trip?.trip_id || tu?.trip?.tripId;
      if (!tu || !tripId) continue;

      const rawStus = tu.stop_time_update ?? tu.stopTimeUpdate ?? [];
      const stopTimeUpdates: StopTimeUpdateRecord[] = rawStus.map((s) => ({
        stopSequence: s.stop_sequence ?? s.stopSequence,
        stopId: s.stop_id ?? s.stopId,
        arrivalDelay: s.arrival?.delay,
        arrivalTime: toEpochSeconds(s.arrival?.time) ?? undefined,
        departureDelay: s.departure?.delay,
        departureTime: toEpochSeconds(s.departure?.time) ?? undefined,
        scheduleRelationship: s.schedule_relationship ?? s.scheduleRelationship,
      }));

      const inferredDelay =
        tu.delay ??
        stopTimeUpdates.find((s) => typeof s.departureDelay === "number")?.departureDelay ??
        stopTimeUpdates.find((s) => typeof s.arrivalDelay === "number")?.arrivalDelay ??
        0;

      const tsSec = toEpochSeconds(tu.timestamp) ?? headerTs ?? Math.floor(Date.now() / 1000);
      updates.push({
        tripId,
        routeId: tu.trip?.route_id || tu.trip?.routeId || null,
        startDate: tu.trip?.start_date || tu.trip?.startDate || null,
        delaySeconds: inferredDelay,
        scheduleRelationship: tu.trip?.schedule_relationship || tu.trip?.scheduleRelationship || "SCHEDULED",
        stopTimeUpdates,
        feedTimestamp: new Date(tsSec * 1000).toISOString(),
      });
    }

    return updates;
  } catch (err) {
    logWarn("Unable to fetch TripUpdates feed", {
      url,
      error: err instanceof Error ? err.message : String(err),
    });
    return [];
  } finally {
    clearTimeout(timeout);
  }
}
