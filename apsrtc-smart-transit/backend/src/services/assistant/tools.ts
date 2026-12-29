import { TransitStore } from "../gtfs/store.js";
import { JourneyService } from "../journey/journeyService.js";
import { TrackingService } from "../tracking/trackingService.js";
import { formatSecondsTo12Hour } from "../../utils/time.js";

/**
 * Verified backend tools exposed to the AI Voice Assistant.
 * Every answer the assistant gives MUST be grounded in outputs from these tools.
 */
export class AssistantTools {
  constructor(
    private readonly store: TransitStore,
    private readonly journeyService: JourneyService,
    private readonly trackingService: TrackingService,
  ) {}

  async searchRoutes(params: { query: string; category?: string; limit?: number }) {
    const routes = await this.store.getRoutes({
      search: params.query,
      category: params.category,
      limit: params.limit ?? 8,
    });
    return {
      count: routes.length,
      routes: routes.map((r) => ({
        routeId: r.id,
        shortName: r.shortName,
        longName: r.longName,
        category: r.category,
      })),
    };
  }

  async findAvailableBuses(params: { from: string; to: string; date?: string; timePreference?: string }) {
    const result = await this.journeyService.searchJourneys({
      from: params.from,
      to: params.to,
      date: params.date,
      timePreference: params.timePreference,
      limit: 8,
    });
    return {
      from: params.from,
      to: params.to,
      date: result.query.date,
      totalMatched: result.totalMatched,
      services: result.services.map((s) => ({
        tripId: s.tripId,
        serviceNumber: s.serviceNumber,
        serviceName: s.serviceName,
        category: s.category,
        departure: s.expectedDeparture,
        arrival: s.expectedArrival,
        durationMinutes: s.durationMinutes,
        status: s.status,
        freshness: s.freshness,
        delayMinutes: s.delayMinutes,
        liveTrackingAvailable: s.liveTrackingAvailable,
        stopCount: s.stopCount,
        mainStops: s.mainStops,
      })),
      message: result.message,
    };
  }

  async getNextBus(params: { from: string; to: string; date?: string }) {
    const result = await this.journeyService.getNextBuses(params.from, params.to, params.date, 3);
    const next = result.services[0] ?? null;
    return {
      from: params.from,
      to: params.to,
      date: result.query.date,
      totalUpcoming: result.totalMatched,
      nextBus: next
        ? {
            tripId: next.tripId,
            serviceNumber: next.serviceNumber,
            serviceName: next.serviceName,
            category: next.category,
            departure: next.expectedDeparture,
            arrival: next.expectedArrival,
            minutesUntilDeparture: next.minutesUntilDeparture,
            durationMinutes: next.durationMinutes,
            status: next.status,
            freshness: next.freshness,
            delayMinutes: next.delayMinutes,
            liveTrackingAvailable: next.liveTrackingAvailable,
            boardingStop: next.boardingStop.name,
            alightingStop: next.alightingStop.name,
            stopCount: next.stopCount,
            mainStops: next.mainStops,
          }
        : null,
      alsoUpcoming: result.services.slice(1).map((s) => ({
        serviceName: s.serviceName,
        departure: s.expectedDeparture,
        arrival: s.expectedArrival,
        freshness: s.freshness,
        mainStops: s.mainStops,
      })),
      message: result.message,
    };
  }

  /**
   * Returns the top main intermediate stops between two stations aggregated across verified trips.
   */
  async getMainStopsBetween(params: { from: string; to: string; date?: string }) {
    const result = await this.journeyService.searchJourneys({
      from: params.from,
      to: params.to,
      date: params.date,
      limit: 20,
    });
    if (result.services.length === 0) {
      return {
        from: params.from,
        to: params.to,
        found: false,
        mainStops: [],
        totalStopsCount: 0,
        sampleServiceName: null,
        message: "No verified bus services found between these stations.",
      };
    }

    // Aggregate main stops weighted by frequency across matching trips and stop connectivity
    const freq = new Map<string, { name: string; count: number; avgOrder: number; stopId: string }>();
    for (const svc of result.services) {
      const between = svc.intermediateStops.slice(1, -1);
      const fromUp = svc.boardingStop.name.toUpperCase();
      const toUp = svc.alightingStop.name.toUpperCase();
      between.forEach((st, idx) => {
        const up = st.stopName.toUpperCase();
        if (up === fromUp || up === toUp || /\bTOWARDS\b/i.test(st.stopName)) return;
        const relPos = between.length > 1 ? idx / (between.length - 1) : 0.5;
        const existing = freq.get(up);
        if (existing) {
          existing.count += 1;
          existing.avgOrder = (existing.avgOrder * (existing.count - 1) + relPos) / existing.count;
        } else {
          freq.set(up, { name: st.stopName, count: 1, avgOrder: relPos, stopId: st.stopId });
        }
      });
    }

    const ranked = Array.from(freq.values())
      .map((item) => ({
        ...item,
        score: item.count * 100 + this.store.getStopConnectivity(item.stopId),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .sort((a, b) => a.avgOrder - b.avgOrder);

    const sample = result.services[0];
    return {
      from: sample.boardingStop.name,
      to: sample.alightingStop.name,
      found: true,
      mainStops: ranked.map((r) => r.name),
      totalStopsCount: sample.stopCount,
      sampleServiceName: sample.serviceName,
      servicesChecked: result.services.length,
    };
  }

  async getBusLocation(params: { busId: string }) {
    const vehicle = this.trackingService.getVehicleByIdOrTrip(params.busId);
    const feedStatus = this.trackingService.getFeedStatus();
    if (!vehicle) {
      return {
        found: false,
        busId: params.busId,
        feedStatus: feedStatus.status,
        message:
          feedStatus.status === "UNAVAILABLE"
            ? "Live tracking is temporarily unavailable because the GTFS-Realtime feed could not be reached."
            : `No active GPS position found for bus "${params.busId}".`,
      };
    }
    return {
      found: true,
      vehicleId: vehicle.vehicleId,
      vehicleLabel: vehicle.vehicleLabel,
      routeName: vehicle.routeName,
      lat: vehicle.lat,
      lon: vehicle.lon,
      speedKmh: vehicle.speed,
      currentStop: vehicle.currentStopName,
      nextStop: vehicle.nextStopName,
      destination: vehicle.destinationName,
      etaNextStopMinutes: vehicle.etaNextStopMinutes,
      delayMinutes: vehicle.delaySeconds ? Math.round(vehicle.delaySeconds / 60) : 0,
      lastUpdated: vehicle.feedTimestamp,
      freshness: vehicle.freshness,
    };
  }

  async getBusETA(params: { busId: string }) {
    const vehicle = this.trackingService.getVehicleByIdOrTrip(params.busId);
    if (!vehicle) {
      const trip = await this.store.getTripByShortNameOrId(params.busId);
      if (!trip) {
        return { found: false, busId: params.busId, message: `No live vehicle or scheduled trip found for "${params.busId}".` };
      }
      const tu = this.trackingService.getTripUpdate(trip.id);
      return {
        found: true,
        tripId: trip.id,
        freshness: tu ? "ESTIMATED" : "SCHEDULED",
        delayMinutes: tu ? Math.round(tu.delaySeconds / 60) : null,
        scheduleRelationship: tu?.scheduleRelationship ?? "SCHEDULED",
        note: tu ? "Calculated from GTFS-RT TripUpdate." : "Live GPS unavailable; showing timetable status only.",
      };
    }
    return {
      found: true,
      vehicleId: vehicle.vehicleId,
      routeName: vehicle.routeName,
      nextStop: vehicle.nextStopName,
      etaNextStopMinutes: vehicle.etaNextStopMinutes,
      delayMinutes: vehicle.delaySeconds ? Math.round(vehicle.delaySeconds / 60) : 0,
      freshness: vehicle.freshness,
      lastUpdated: vehicle.feedTimestamp,
    };
  }

  async getUpcomingStops(params: { busId: string }) {
    const vehicle = this.trackingService.getVehicleByIdOrTrip(params.busId);
    const tripId = vehicle?.tripId ?? (await this.store.getTripByShortNameOrId(params.busId))?.id;
    if (!tripId) {
      return { found: false, busId: params.busId, message: `No trip found for "${params.busId}".` };
    }
    const stopTimes = await this.store.getStopTimesForTrip(tripId);
    const startSeq = vehicle?.currentStopSeq ?? 0;
    const upcoming = stopTimes
      .filter((st) => st.stopSequence >= startSeq)
      .slice(0, 10)
      .map((st) => ({
        stopSequence: st.stopSequence,
        stopName: st.stop.name,
        scheduledArrival: st.arrivalSeconds !== null ? formatSecondsTo12Hour(st.arrivalSeconds) : null,
        scheduledDeparture: st.departureSeconds !== null ? formatSecondsTo12Hour(st.departureSeconds) : null,
      }));
    return {
      found: true,
      tripId,
      freshness: vehicle?.freshness ?? "SCHEDULED",
      upcomingStops: upcoming,
    };
  }

  async getNearbyStops(params: { lat: number; lon: number; radiusKm?: number }) {
    const stops = await this.store.getNearbyStops(params.lat, params.lon, params.radiusKm ?? 5, 8);
    return {
      count: stops.length,
      stops: stops.map((s) => ({
        id: s.id,
        name: s.name,
        distanceKm: s.distanceKm,
        lat: s.lat,
        lon: s.lon,
      })),
    };
  }
}
