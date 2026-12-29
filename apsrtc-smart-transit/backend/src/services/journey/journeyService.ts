import { IntermediateStopDTO, JourneyServiceDTO, StopRecord } from "../../types/transit.js";
import {
  buildServiceDateTimeIso,
  formatSecondsTo12Hour,
  formatSecondsToGtfsTime,
  getLocalDateTimeParts,
  parseGtfsTimeToSeconds,
  toGtfsDate,
} from "../../utils/time.js";
import { TransitStore } from "../gtfs/store.js";
import { TrackingService } from "../tracking/trackingService.js";

export interface JourneySearchParams {
  from: string;
  to: string;
  date?: string; // YYYY-MM-DD
  timePreference?: string; // "HH:MM" or "morning" | "afternoon" | "evening" | "night"
  busType?: string;
  onlyLive?: boolean;
  onlyWithUpdates?: boolean;
  upcomingOnly?: boolean;
  limit?: number;
}

export interface JourneySearchResult {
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

function getTimeWindowSeconds(pref?: string): { min: number; max: number } | null {
  if (!pref) return null;
  const lower = pref.toLowerCase().trim();
  if (lower === "morning") return { min: 5 * 3600, max: 12 * 3600 };
  if (lower === "afternoon") return { min: 12 * 3600, max: 17 * 3600 };
  if (lower === "evening") return { min: 17 * 3600, max: 21 * 3600 };
  if (lower === "night") return { min: 21 * 3600, max: 29 * 3600 };
  const parsed = parseGtfsTimeToSeconds(lower);
  if (parsed !== null) {
    return { min: parsed, max: parsed + 6 * 3600 };
  }
  return null;
}

export class JourneyService {
  constructor(
    private readonly store: TransitStore,
    private readonly tracking: TrackingService,
  ) {}

  async searchJourneys(params: JourneySearchParams): Promise<JourneySearchResult> {
    const localNow = getLocalDateTimeParts();
    const dateInput = params.date?.trim() || localNow.dateStr;
    const gtfsDate = toGtfsDate(dateInput) ?? localNow.gtfsDateStr;
    const isToday = gtfsDate === localNow.gtfsDateStr;

    const originMatches: StopRecord[] = await this.store.findMatchingStopIds(params.from, 10);
    const destMatches: StopRecord[] = await this.store.findMatchingStopIds(params.to, 10);

    if (originMatches.length === 0 || destMatches.length === 0) {
      return {
        query: { from: params.from, to: params.to, date: dateInput, gtfsDate, timePreference: params.timePreference },
        originMatches: originMatches.map((s) => ({ id: s.id, name: s.name })),
        destinationMatches: destMatches.map((s) => ({ id: s.id, name: s.name })),
        services: [],
        totalMatched: 0,
        message: "No verified bus services found for this journey.",
      };
    }

    const originIds = originMatches.map((s) => s.id);
    const destIds = destMatches.map((s) => s.id);

    const rawMatches = await this.store.findTripsBetweenStops(originIds, destIds, gtfsDate, 200);
    const services: JourneyServiceDTO[] = [];
    const timeWindow = getTimeWindowSeconds(params.timePreference);
    const busTypeFilter = params.busType?.trim().toUpperCase();

    for (const m of rawMatches) {
      const baseDepSec = m.boarding.departureSeconds ?? m.boarding.arrivalSeconds;
      const baseArrSec = m.alighting.arrivalSeconds ?? m.alighting.departureSeconds;
      if (baseDepSec === null || baseArrSec === null || baseArrSec < baseDepSec) continue;

      const tripUpdate = this.tracking.getTripUpdate(m.trip.id);
      const vehicle = this.tracking.getVehicleByIdOrTrip(m.trip.id);
      const isCancelled = tripUpdate?.scheduleRelationship === "CANCELED";
      const delaySeconds = tripUpdate?.delaySeconds ?? 0;
      const expectedDepSec = baseDepSec + delaySeconds;
      const expectedArrSec = baseArrSec + delaySeconds;

      // Skip already-departed buses when searching upcoming today
      if (params.upcomingOnly && isToday && expectedDepSec < localNow.secondsSinceMidnight - 60) {
        continue;
      }

      if (timeWindow && (expectedDepSec < timeWindow.min || expectedDepSec > timeWindow.max)) {
        continue;
      }
      if (busTypeFilter && m.route.category.toUpperCase() !== busTypeFilter) {
        continue;
      }
      const liveTrackingAvailable = Boolean(vehicle && vehicle.freshness === "LIVE");
      if (params.onlyLive && !liveTrackingAvailable) continue;
      if (params.onlyWithUpdates && !tripUpdate) continue;

      const boardingIdx = m.allStopTimes.findIndex((s) => s.stopSequence === m.boarding.stopSequence);
      const alightingIdx = m.allStopTimes.findIndex((s) => s.stopSequence === m.alighting.stopSequence);
      const slice =
        boardingIdx >= 0 && alightingIdx > boardingIdx
          ? m.allStopTimes.slice(boardingIdx, alightingIdx + 1)
          : [m.boarding, m.alighting];

      const intermediateStops: IntermediateStopDTO[] = slice.map((st) => {
        const stopUpdate = tripUpdate?.stopTimeUpdates.find(
          (su) => su.stopSequence === st.stopSequence || su.stopId === st.stopId,
        );
        const sDelay = stopUpdate?.departureDelay ?? stopUpdate?.arrivalDelay ?? delaySeconds;
        const aSec = st.arrivalSeconds;
        const dSec = st.departureSeconds;
        return {
          stopId: st.stopId,
          stopName: st.stop.name,
          stopSequence: st.stopSequence,
          lat: st.stop.lat,
          lon: st.stop.lon,
          scheduledArrival: aSec !== null ? formatSecondsTo12Hour(aSec) : null,
          scheduledDeparture: dSec !== null ? formatSecondsTo12Hour(dSec) : null,
          expectedArrival: aSec !== null ? formatSecondsTo12Hour(aSec + sDelay) : null,
          expectedDeparture: dSec !== null ? formatSecondsTo12Hour(dSec + sDelay) : null,
          arrivalSeconds: aSec,
          departureSeconds: dSec,
          delaySeconds: tripUpdate ? sDelay : null,
          timepoint: st.timepoint ?? 1,
        };
      });

      let status: JourneyServiceDTO["status"] = "SCHEDULED";
      if (isCancelled) status = "CANCELLED";
      else if (tripUpdate && Math.abs(delaySeconds) >= 120) status = delaySeconds > 0 ? "DELAYED" : "ON_TIME";
      else if (tripUpdate || liveTrackingAvailable) status = "ON_TIME";

      const freshness: JourneyServiceDTO["freshness"] = liveTrackingAvailable
        ? "LIVE"
        : tripUpdate
          ? "ESTIMATED"
          : vehicle?.freshness === "STALE"
            ? "STALE"
            : "SCHEDULED";

      const durationMinutes = Math.max(1, Math.round((expectedArrSec - expectedDepSec) / 60));
      const minutesUntilDeparture = isToday
        ? Math.round((expectedDepSec - localNow.secondsSinceMidnight) / 60)
        : null;

      // Pick up to 5 main intermediate stops (exclude boarding/alighting, directional flyovers, duplicates)
      const between = intermediateStops.slice(1, -1);
      const boardingUpper = m.boarding.stop.name.toUpperCase();
      const alightingUpper = m.alighting.stop.name.toUpperCase();
      const filteredBetween = between.filter((st) => {
        const up = st.stopName.toUpperCase();
        if (up === boardingUpper || up === alightingUpper) return false;
        if (/\bTOWARDS\b/i.test(st.stopName)) return false;
        return true;
      });
      const rankedMain = [...filteredBetween]
        .map((st, idx) => ({
          st,
          idx,
          score:
            this.store.getStopConnectivity(st.stopId) +
            (st.timepoint === 1 ? 50 : 0) +
            (/BUS STATION|DEPOT|BYPASS|JUNCTION/i.test(st.stopName) ? 20 : 0),
        }))
        .sort((a, b) => b.score - a.score);

      const selectedNames = new Set<string>();
      const pickedIndices = new Set<number>();
      for (const item of rankedMain) {
        if (pickedIndices.size >= 5) break;
        const key = item.st.stopName.toUpperCase().trim();
        if (selectedNames.has(key)) continue;
        selectedNames.add(key);
        pickedIndices.add(item.idx);
      }
      const mainStops = filteredBetween
        .filter((_, idx) => pickedIndices.has(idx))
        .map((st) => st.stopName);

      services.push({
        tripId: m.trip.id,
        routeId: m.route.id,
        serviceNumber: m.trip.shortName ?? m.route.shortName ?? null,
        serviceName: m.route.longName,
        category: m.route.category,
        originStop: {
          id: m.allStopTimes[0]?.stop.id ?? m.boarding.stop.id,
          name: m.allStopTimes[0]?.stop.name ?? m.boarding.stop.name,
          lat: m.allStopTimes[0]?.stop.lat ?? m.boarding.stop.lat,
          lon: m.allStopTimes[0]?.stop.lon ?? m.boarding.stop.lon,
        },
        destinationStop: {
          id: m.allStopTimes[m.allStopTimes.length - 1]?.stop.id ?? m.alighting.stop.id,
          name: m.allStopTimes[m.allStopTimes.length - 1]?.stop.name ?? m.alighting.stop.name,
          lat: m.allStopTimes[m.allStopTimes.length - 1]?.stop.lat ?? m.alighting.stop.lat,
          lon: m.allStopTimes[m.allStopTimes.length - 1]?.stop.lon ?? m.alighting.stop.lon,
        },
        boardingStop: {
          id: m.boarding.stop.id,
          name: m.boarding.stop.name,
          sequence: m.boarding.stopSequence,
          lat: m.boarding.stop.lat,
          lon: m.boarding.stop.lon,
        },
        alightingStop: {
          id: m.alighting.stop.id,
          name: m.alighting.stop.name,
          sequence: m.alighting.stopSequence,
          lat: m.alighting.stop.lat,
          lon: m.alighting.stop.lon,
        },
        scheduledDeparture: m.boarding.departureTime ?? formatSecondsToGtfsTime(baseDepSec),
        scheduledArrival: m.alighting.arrivalTime ?? formatSecondsToGtfsTime(baseArrSec),
        expectedDeparture: formatSecondsTo12Hour(expectedDepSec),
        expectedArrival: formatSecondsTo12Hour(expectedArrSec),
        expectedDepartureIso: buildServiceDateTimeIso(gtfsDate, expectedDepSec),
        expectedArrivalIso: buildServiceDateTimeIso(gtfsDate, expectedArrSec),
        departureSeconds: expectedDepSec,
        arrivalSeconds: expectedArrSec,
        durationMinutes,
        minutesUntilDeparture,
        stopCount: Math.max(0, intermediateStops.length - 2),
        mainStops,
        intermediateStops,
        status,
        freshness,
        delayMinutes: tripUpdate ? Math.round(delaySeconds / 60) : null,
        liveTrackingAvailable,
        vehicleId: vehicle?.vehicleId ?? null,
        vehicleLabel: vehicle?.vehicleLabel ?? null,
        currentLocation: vehicle
          ? { lat: vehicle.lat, lon: vehicle.lon, label: vehicle.currentStopName ?? vehicle.nextStopName ?? null }
          : null,
        lastUpdated: vehicle?.feedTimestamp ?? tripUpdate?.feedTimestamp ?? null,
        direct: true,
      });
    }

    services.sort((a, b) => a.departureSeconds - b.departureSeconds);
    const limit = Math.min(params.limit ?? 50, 100);
    const sliced = services.slice(0, limit);

    return {
      query: { from: params.from, to: params.to, date: dateInput, gtfsDate, timePreference: params.timePreference },
      originMatches: originMatches.map((s) => ({ id: s.id, name: s.name })),
      destinationMatches: destMatches.map((s) => ({ id: s.id, name: s.name })),
      services: sliced,
      totalMatched: services.length,
      message: sliced.length === 0 ? "No verified bus services found for this journey." : null,
    };
  }

  async getNextBuses(from: string, to: string, date?: string, limit = 5): Promise<JourneySearchResult> {
    return this.searchJourneys({
      from,
      to,
      date,
      upcomingOnly: true,
      limit,
    });
  }
}
