import { EventEmitter } from "events";
import { env } from "../../config/env.js";
import { FeedStatusDTO, TripUpdateRecord, VehiclePositionRecord } from "../../types/transit.js";
import { estimateTravelMinutes, haversineKm } from "../../utils/geo.js";
import { logInfo, logWarn } from "../../utils/logger.js";
import { TransitStore } from "../gtfs/store.js";
import { fetchTripUpdatesFeed, fetchVehiclePositionsFeed } from "./gtfsRtProvider.js";

/**
 * Manages live vehicle positions, trip updates, freshness checks, and broadcasts updates.
 * Strictly never simulates vehicle coordinates when live GPS feeds are unavailable.
 */
export class TrackingService extends EventEmitter {
  private vehicles = new Map<string, VehiclePositionRecord>();
  private vehiclesByTrip = new Map<string, VehiclePositionRecord>();
  private tripUpdates = new Map<string, TripUpdateRecord>();
  private status: FeedStatusDTO = {
    enabled: env.GTFS_RT_ENABLED,
    healthy: false,
    status: "UNAVAILABLE",
    lastPollAt: null,
    lastSuccessAt: null,
    feedTimestamp: null,
    ageSeconds: null,
    activeVehicles: 0,
    matchedTrips: 0,
    tripUpdatesCount: 0,
    sourceUrl: env.GTFS_REALTIME_SOURCE,
    error: env.GTFS_RT_ENABLED ? "Waiting for initial live feed poll." : "GTFS-Realtime polling is disabled.",
  };

  constructor(private readonly store: TransitStore) {
    super();
  }

  public getFeedStatus(): FeedStatusDTO {
    // Recompute freshness dynamically on read
    if (this.status.feedTimestamp) {
      const age = Math.max(0, Math.round((Date.now() - new Date(this.status.feedTimestamp).getTime()) / 1000));
      const isLive = age <= env.GTFS_RT_MAX_STALE_SECONDS && this.status.activeVehicles > 0;
      return {
        ...this.status,
        ageSeconds: age,
        status: isLive ? "LIVE" : this.status.activeVehicles > 0 ? "STALE" : "UNAVAILABLE",
        healthy: isLive,
      };
    }
    return { ...this.status };
  }

  public getVehicles(options?: { routeId?: string; tripId?: string; search?: string; limit?: number }): VehiclePositionRecord[] {
    const now = Date.now();
    let list = Array.from(this.vehicles.values()).map((v) => {
      const age = Math.max(0, (now - new Date(v.feedTimestamp).getTime()) / 1000);
      const freshness: VehiclePositionRecord["freshness"] = age <= env.GTFS_RT_MAX_STALE_SECONDS ? "LIVE" : "STALE";
      return {
        ...v,
        freshness,
        source: freshness === "LIVE" ? ("gtfs-rt" as const) : ("last-known" as const),
      };
    });

    if (options?.routeId) list = list.filter((v) => v.routeId === options.routeId);
    if (options?.tripId) list = list.filter((v) => v.tripId === options.tripId);
    if (options?.search?.trim()) {
      const q = options.search.trim().toUpperCase();
      list = list.filter(
        (v) =>
          v.vehicleId.toUpperCase().includes(q) ||
          (v.vehicleLabel ?? "").toUpperCase().includes(q) ||
          (v.tripId ?? "").toUpperCase().includes(q) ||
          (v.routeName ?? "").toUpperCase().includes(q) ||
          (v.nextStopName ?? "").toUpperCase().includes(q) ||
          (v.destinationName ?? "").toUpperCase().includes(q),
      );
    }

    const limit = Math.min(options?.limit ?? 300, 1000);
    return list.slice(0, limit);
  }

  public getVehicleByIdOrTrip(id: string): VehiclePositionRecord | null {
    const q = id.trim();
    if (!q) return null;
    if (this.vehicles.has(q)) return this.vehicles.get(q)!;
    if (this.vehiclesByTrip.has(q)) return this.vehiclesByTrip.get(q)!;
    const upper = q.toUpperCase();
    for (const v of this.vehicles.values()) {
      if (
        (v.vehicleLabel ?? "").toUpperCase() === upper ||
        (v.tripId ?? "").toUpperCase() === upper ||
        v.vehicleId.toUpperCase().includes(upper)
      ) {
        return v;
      }
    }
    return null;
  }

  public getTripUpdate(tripId: string): TripUpdateRecord | null {
    return this.tripUpdates.get(tripId) ?? null;
  }

  public async pollOnce(): Promise<FeedStatusDTO> {
    if (!env.GTFS_RT_ENABLED) return this.getFeedStatus();

    const polledAt = new Date().toISOString();
    this.status.lastPollAt = polledAt;

    try {
      const [{ positions, feedTimestampIso }, updates] = await Promise.all([
        fetchVehiclePositionsFeed(env.GTFS_REALTIME_SOURCE),
        fetchTripUpdatesFeed(env.GTFS_RT_TRIP_UPDATES_URL),
      ]);

      this.tripUpdates.clear();
      for (const u of updates) {
        this.tripUpdates.set(u.tripId, u);
      }

      const nextVehicles = new Map<string, VehiclePositionRecord>();
      const nextByTrip = new Map<string, VehiclePositionRecord>();
      let matchedTrips = 0;

      for (const pos of positions) {
        const enriched = await this.enrichVehicle(pos);
        if (enriched.tripId && enriched.routeName) matchedTrips++;
        nextVehicles.set(enriched.vehicleId, enriched);
        if (enriched.tripId) nextByTrip.set(enriched.tripId, enriched);
      }

      this.vehicles = nextVehicles;
      this.vehiclesByTrip = nextByTrip;

      const latestTs = feedTimestampIso ?? polledAt;
      const ageSeconds = Math.max(0, Math.round((Date.now() - new Date(latestTs).getTime()) / 1000));
      const isLive = ageSeconds <= env.GTFS_RT_MAX_STALE_SECONDS && nextVehicles.size > 0;

      this.status = {
        enabled: true,
        healthy: isLive,
        status: isLive ? "LIVE" : nextVehicles.size > 0 ? "STALE" : "UNAVAILABLE",
        lastPollAt: polledAt,
        lastSuccessAt: polledAt,
        feedTimestamp: latestTs,
        ageSeconds,
        activeVehicles: nextVehicles.size,
        matchedTrips,
        tripUpdatesCount: updates.length,
        sourceUrl: env.GTFS_REALTIME_SOURCE,
        error: nextVehicles.size === 0 ? "Live feed responded with 0 active vehicles." : null,
      };

      // Emit snapshot for Socket.IO listeners
      this.emit("update", {
        status: this.getFeedStatus(),
        vehicles: this.getVehicles({ limit: 500 }),
      });

      logInfo("GTFS-RT poll complete", {
        vehicles: nextVehicles.size,
        matchedTrips,
        tripUpdates: updates.length,
        status: this.status.status,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.status = {
        ...this.status,
        healthy: false,
        status: this.vehicles.size > 0 ? "STALE" : "UNAVAILABLE",
        error: `Live tracking temporarily unavailable (${msg}). Static timetable remains available.`,
      };
      logWarn("GTFS-RT poll failed", { error: msg });
    }

    return this.getFeedStatus();
  }

  private async enrichVehicle(pos: VehiclePositionRecord): Promise<VehiclePositionRecord> {
    const out: VehiclePositionRecord = { ...pos };
    if (pos.tripId) {
      const tu = this.tripUpdates.get(pos.tripId);
      if (tu) {
        out.delaySeconds = tu.delaySeconds;
        out.scheduleRelationship = tu.scheduleRelationship;
      }
      const trip = await this.store.getTripById(pos.tripId);
      if (trip) {
        const route = await this.store.getRouteById(trip.routeId);
        out.routeId = out.routeId ?? trip.routeId;
        out.routeName = route?.longName ?? route?.shortName ?? trip.routeId;
        out.destinationName = trip.headsign ?? null;

        const stopTimes = await this.store.getStopTimesForTrip(trip.id);
        if (stopTimes.length > 0) {
          if (!out.destinationName) {
            out.destinationName = stopTimes[stopTimes.length - 1].stop.name;
          }
          // Determine current and next stop using sequence or nearest stop
          let nextIdx = -1;
          if (typeof pos.currentStopSeq === "number") {
            const idx = stopTimes.findIndex((s) => s.stopSequence >= pos.currentStopSeq!);
            nextIdx = idx >= 0 ? idx : stopTimes.length - 1;
          } else {
            let bestDist = Infinity;
            let bestIdx = 0;
            for (let i = 0; i < stopTimes.length; i++) {
              const d = haversineKm(pos.lat, pos.lon, stopTimes[i].stop.lat, stopTimes[i].stop.lon);
              if (d < bestDist) {
                bestDist = d;
                bestIdx = i;
              }
            }
            out.currentStopName = stopTimes[bestIdx].stop.name;
            out.currentStopId = stopTimes[bestIdx].stop.id;
            nextIdx = Math.min(stopTimes.length - 1, bestIdx + 1);
          }

          if (nextIdx >= 0 && nextIdx < stopTimes.length) {
            const nextStop = stopTimes[nextIdx];
            out.nextStopId = nextStop.stop.id;
            out.nextStopName = nextStop.stop.name;
            const distKm = haversineKm(pos.lat, pos.lon, nextStop.stop.lat, nextStop.stop.lon);
            const speed = out.speed && out.speed >= 8 ? out.speed : 35;
            out.etaNextStopMinutes = estimateTravelMinutes(distKm, speed);
          }
        }
      }
    }
    if (!out.currentStopName && out.currentStopId) {
      const stop = await this.store.getStopById(out.currentStopId);
      if (stop) out.currentStopName = stop.name;
    }
    if (!out.routeName && out.routeId) {
      const route = await this.store.getRouteById(out.routeId);
      out.routeName = route?.longName ?? route?.shortName ?? out.routeId;
    }
    return out;
  }
}
