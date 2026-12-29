import { PrismaClient } from "@prisma/client";
import fs from "fs";
import { env } from "../../config/env.js";
import {
  CalendarDateRecord,
  CalendarRecord,
  DatasetMode,
  DatasetSummaryDTO,
  RouteRecord,
  ShapePoint,
  StopRecord,
  StopTimeRecord,
  TripRecord,
} from "../../types/transit.js";
import { normalizePlaceName, stringSimilarity } from "../../utils/aliases.js";
import { haversineKm } from "../../utils/geo.js";
import { logInfo, logWarn } from "../../utils/logger.js";
import { getWeekdayForGtfsDate, toGtfsDate } from "../../utils/time.js";
import { ParsedGtfsFeed, parseGtfsSource } from "./parser.js";

/**
 * Unified Transit Data Store.
 *
 * Priority:
 * 1. PostgreSQL via Prisma (when DATABASE_URL is configured and reachable with imported stops).
 * 2. Local real GTFS dataset (`GTFS_LOCAL_PATH`, e.g., `reclaimchennai/apsrtc` zip or folder) loaded into an indexed in-memory store.
 * 3. Transparent empty state (never fabricates schedules or routes).
 */
export class TransitStore {
  public mode: DatasetMode = "empty";
  public sourceDescription = "No GTFS dataset loaded yet. Run `npm run gtfs:fetch` (and optionally `npm run gtfs:import`).";
  public loadedAt: string | null = null;

  private prisma: PrismaClient | null = null;
  private stops = new Map<string, StopRecord>();
  private stopsList: StopRecord[] = [];
  private routes = new Map<string, RouteRecord>();
  private routesList: RouteRecord[] = [];
  private trips = new Map<string, TripRecord>();
  private tripsByRoute = new Map<string, TripRecord[]>();
  private stopTimesByTrip = new Map<string, StopTimeRecord[]>();
  private tripsByStop = new Map<string, Array<{ tripId: string; stopSequence: number; departureSeconds: number | null; arrivalSeconds: number | null }>>();
  private calendarsByService = new Map<string, CalendarRecord[]>();
  private calendarDatesByService = new Map<string, Map<string, number>>();
  private shapes = new Map<string, ShapePoint[]>();
  private stopTimesCount = 0;

  async initialize(options?: { gtfsPath?: string; skipPostgres?: boolean }): Promise<DatasetSummaryDTO> {
    if (!options?.skipPostgres && env.DATABASE_URL) {
      try {
        const prisma = new PrismaClient();
        await prisma.$connect();
        const stopCount = await prisma.stop.count();
        if (stopCount > 0) {
          this.prisma = prisma;
          this.mode = "postgres";
          this.sourceDescription = "PostgreSQL database (Prisma ORM)";
          this.loadedAt = new Date().toISOString();
          logInfo("TransitStore connected to PostgreSQL", { stopCount });
          // Still load local shapes into memory if available for fast polyline rendering
          const localZip = options?.gtfsPath ?? env.gtfsLocalResolvedPath;
          if (fs.existsSync(localZip)) {
            try {
              const feed = parseGtfsSource(localZip);
              this.shapes = feed.shapes;
            } catch {
              // optional
            }
          }
          return this.getSummary();
        }
        await prisma.$disconnect();
        logWarn("PostgreSQL connected but stops table is empty; falling back to local GTFS archive if present.");
      } catch (err) {
        logWarn("PostgreSQL not reachable; checking for local GTFS archive.", {
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const candidatePath = options?.gtfsPath ?? env.gtfsLocalResolvedPath;
    if (candidatePath && fs.existsSync(candidatePath)) {
      const feed = parseGtfsSource(candidatePath);
      this.loadFromParsedFeed(feed, `Local GTFS dataset (${candidatePath})`);
      return this.getSummary();
    }

    this.mode = "empty";
    this.loadedAt = new Date().toISOString();
    logWarn("No PostgreSQL data or local GTFS archive found. Serving empty state until real data is fetched/imported.", {
      expectedPath: candidatePath,
    });
    return this.getSummary();
  }

  public loadFromParsedFeed(feed: ParsedGtfsFeed, sourceDescription = "Parsed GTFS feed") {
    this.stops.clear();
    this.routes.clear();
    this.trips.clear();
    this.tripsByRoute.clear();
    this.stopTimesByTrip.clear();
    this.tripsByStop.clear();
    this.calendarsByService.clear();
    this.calendarDatesByService.clear();

    for (const s of feed.stops) this.stops.set(s.id, s);
    this.stopsList = Array.from(this.stops.values());

    for (const r of feed.routes) this.routes.set(r.id, r);
    this.routesList = Array.from(this.routes.values());

    for (const c of feed.calendars) {
      const list = this.calendarsByService.get(c.serviceId) ?? [];
      list.push(c);
      this.calendarsByService.set(c.serviceId, list);
    }

    for (const cd of feed.calendarDates) {
      let byDate = this.calendarDatesByService.get(cd.serviceId);
      if (!byDate) {
        byDate = new Map<string, number>();
        this.calendarDatesByService.set(cd.serviceId, byDate);
      }
      byDate.set(cd.date, cd.exceptionType);
    }

    for (const t of feed.trips) {
      this.trips.set(t.id, t);
      const list = this.tripsByRoute.get(t.routeId) ?? [];
      list.push(t);
      this.tripsByRoute.set(t.routeId, list);
    }

    for (const st of feed.stopTimes) {
      if (!this.trips.has(st.tripId) || !this.stops.has(st.stopId)) continue;
      const tripList = this.stopTimesByTrip.get(st.tripId) ?? [];
      tripList.push(st);
      this.stopTimesByTrip.set(st.tripId, tripList);
    }
    for (const tripList of this.stopTimesByTrip.values()) {
      tripList.sort((a, b) => a.stopSequence - b.stopSequence);
      for (const st of tripList) {
        const idx = this.tripsByStop.get(st.stopId) ?? [];
        idx.push({
          tripId: st.tripId,
          stopSequence: st.stopSequence,
          departureSeconds: st.departureSeconds,
          arrivalSeconds: st.arrivalSeconds,
        });
        this.tripsByStop.set(st.stopId, idx);
      }
    }

    this.shapes = feed.shapes;
    this.stopTimesCount = feed.stopTimes.length;
    // Release flat stopTimes array so GC reclaims it immediately
    feed.stopTimes.length = 0;
    this.mode = "gtfs-memory";
    this.sourceDescription = sourceDescription;
    this.loadedAt = new Date().toISOString();
  }

  public getPrisma(): PrismaClient | null {
    return this.prisma;
  }

  async getSummary(): Promise<DatasetSummaryDTO> {
    if (this.mode === "postgres" && this.prisma) {
      const [routesCount, stopsCount, tripsCount, stopTimesCount] = await Promise.all([
        this.prisma.route.count(),
        this.prisma.stop.count(),
        this.prisma.trip.count(),
        this.prisma.stopTime.count(),
      ]);
      return {
        mode: this.mode,
        loaded: stopsCount > 0,
        sourceDescription: this.sourceDescription,
        routesCount,
        stopsCount,
        tripsCount,
        stopTimesCount,
        shapesCount: this.shapes.size,
        loadedAt: this.loadedAt,
      };
    }

    return {
      mode: this.mode,
      loaded: this.stopsList.length > 0,
      sourceDescription: this.sourceDescription,
      routesCount: this.routesList.length,
      stopsCount: this.stopsList.length,
      tripsCount: this.trips.size,
      stopTimesCount: this.stopTimesCount,
      shapesCount: this.shapes.size,
      loadedAt: this.loadedAt,
    };
  }

  async getStops(limit = 100, offset = 0): Promise<StopRecord[]> {
    if (this.mode === "postgres" && this.prisma) {
      return this.prisma.stop.findMany({
        take: Math.min(limit, 500),
        skip: Math.max(0, offset),
        orderBy: { name: "asc" },
      });
    }
    return this.stopsList.slice(offset, offset + Math.min(limit, 500));
  }

  public getStopConnectivity(stopId: string): number {
    return this.tripsByStop.get(stopId)?.length ?? 0;
  }

  async getStopById(id: string): Promise<StopRecord | null> {
    if (this.mode === "postgres" && this.prisma) {
      return this.prisma.stop.findUnique({ where: { id } });
    }
    return this.stops.get(id) ?? null;
  }

  /**
   * Smart stop search with Telugu mapping, APSRTC aliases, exact/prefix/substring ranking,
   * and fuzzy fallback (helpful for speech-to-text transcripts).
   */
  async searchStops(query: string, limit = 15): Promise<StopRecord[]> {
    const raw = query.trim();
    if (!raw) return this.getStops(limit, 0);
    const norm = normalizePlaceName(raw);

    if (this.mode === "postgres" && this.prisma) {
      const exactOrContains = await this.prisma.stop.findMany({
        where: {
          OR: [
            { normalizedName: { equals: norm } },
            { normalizedName: { startsWith: norm } },
            { normalizedName: { contains: norm } },
            { name: { contains: raw, mode: "insensitive" } },
            { code: { equals: raw, mode: "insensitive" } },
          ],
        },
        take: limit * 2,
      });
      return this.rankStops(exactOrContains, norm).slice(0, limit);
    }

    const candidates: Array<{ stop: StopRecord; score: number }> = [];
    for (const s of this.stopsList) {
      if (s.normalizedName === norm || s.id.toUpperCase() === raw.toUpperCase() || s.code?.toUpperCase() === raw.toUpperCase()) {
        candidates.push({ stop: s, score: 100 });
      } else if (s.normalizedName.startsWith(norm)) {
        candidates.push({ stop: s, score: 90 - Math.min(10, (s.normalizedName.length - norm.length) * 0.2) });
      } else if (s.normalizedName.includes(norm) || s.name.toUpperCase().includes(raw.toUpperCase())) {
        const degreeBonus = Math.min(8, (this.tripsByStop.get(s.id)?.length ?? 0) * 0.05);
        candidates.push({ stop: s, score: 75 + degreeBonus - Math.min(15, s.normalizedName.length * 0.1) });
      }
    }

    if (candidates.length === 0 && norm.length >= 3) {
      // Fuzzy fallback for voice STT typos
      for (const s of this.stopsList) {
        const sim = stringSimilarity(norm, s.normalizedName);
        if (sim >= 0.72) {
          candidates.push({ stop: s, score: sim * 70 });
        }
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates.slice(0, limit).map((c) => c.stop);
  }

  private rankStops(list: StopRecord[], norm: string): StopRecord[] {
    return [...list].sort((a, b) => {
      const score = (s: StopRecord) => {
        if (s.normalizedName === norm) return 100;
        if (s.normalizedName.startsWith(norm)) return 90 - Math.min(10, s.normalizedName.length * 0.1);
        if (s.normalizedName.includes(norm)) return 75 - Math.min(15, s.normalizedName.length * 0.1);
        return 50;
      };
      return score(b) - score(a);
    });
  }

  async findMatchingStopIds(queryOrId: string, maxMatches = 8): Promise<StopRecord[]> {
    const exactId = await this.getStopById(queryOrId);
    if (exactId) {
      return [exactId];
    }
    const norm = normalizePlaceName(queryOrId);
    const matches = await this.searchStops(queryOrId, maxMatches);
    const exactNames = matches.filter((m) => m.normalizedName === norm);
    if (exactNames.length > 0) {
      return exactNames;
    }
    // Exclude directional highway flyovers like "Mangalagiri Flyover -Towards Guntur"
    const filtered = matches.filter((m) => !/\bTOWARDS\b/i.test(m.name));
    return filtered.length > 0 ? filtered : matches;
  }

  async getNearbyStops(lat: number, lon: number, radiusKm = 5, limit = 20): Promise<Array<StopRecord & { distanceKm: number; tripCount: number }>> {
    const pool =
      this.mode === "postgres" && this.prisma
        ? await this.prisma.stop.findMany({
            where: {
              lat: { gte: lat - radiusKm / 100, lte: lat + radiusKm / 100 },
              lon: { gte: lon - radiusKm / 100, lte: lon + radiusKm / 100 },
            },
            take: 500,
          })
        : this.stopsList;

    const results: Array<StopRecord & { distanceKm: number; tripCount: number }> = [];
    for (const s of pool) {
      const d = haversineKm(lat, lon, s.lat, s.lon);
      if (d <= radiusKm) {
        results.push({
          ...s,
          distanceKm: Math.round(d * 100) / 100,
          tripCount: this.mode === "gtfs-memory" ? (this.tripsByStop.get(s.id)?.length ?? 0) : 0,
        });
      }
    }
    results.sort((a, b) => a.distanceKm - b.distanceKm);
    return results.slice(0, limit);
  }

  async getRoutes(options?: { search?: string; category?: string; limit?: number; offset?: number }): Promise<RouteRecord[]> {
    const limit = Math.min(options?.limit ?? 50, 200);
    const offset = Math.max(0, options?.offset ?? 0);
    const search = options?.search?.trim().toUpperCase();
    const category = options?.category?.trim().toUpperCase();

    if (this.mode === "postgres" && this.prisma) {
      const rows = await this.prisma.route.findMany({
        where: {
          AND: [
            search
              ? {
                  OR: [
                    { longName: { contains: search, mode: "insensitive" } },
                    { shortName: { contains: search, mode: "insensitive" } },
                    { id: { contains: search, mode: "insensitive" } },
                  ],
                }
              : {},
            category ? { category: { equals: options!.category, mode: "insensitive" } } : {},
          ],
        },
        take: limit,
        skip: offset,
        orderBy: { longName: "asc" },
      });
      return rows.map((r) => ({ ...r, category: r.category ?? "APSRTC Bus" }));
    }

    let list = this.routesList;
    if (search) {
      list = list.filter(
        (r) =>
          r.longName.toUpperCase().includes(search) ||
          (r.shortName ?? "").toUpperCase().includes(search) ||
          r.id.toUpperCase().includes(search),
      );
    }
    if (category) {
      list = list.filter((r) => r.category.toUpperCase() === category);
    }
    return list.slice(offset, offset + limit);
  }

  async getRouteById(id: string): Promise<RouteRecord | null> {
    if (this.mode === "postgres" && this.prisma) {
      const row = await this.prisma.route.findUnique({ where: { id } });
      return row ? { ...row, category: row.category ?? "APSRTC Bus" } : null;
    }
    return this.routes.get(id) ?? null;
  }

  async getRouteCategories(): Promise<string[]> {
    if (this.mode === "postgres" && this.prisma) {
      const rows = await this.prisma.route.findMany({
        select: { category: true },
        distinct: ["category"],
      });
      return rows.map((r) => r.category).filter((c): c is string => Boolean(c)).sort();
    }
    const set = new Set<string>();
    for (const r of this.routesList) set.add(r.category);
    return Array.from(set).sort();
  }

  async getTripsForRoute(routeId: string, limit = 100): Promise<TripRecord[]> {
    if (this.mode === "postgres" && this.prisma) {
      return this.prisma.trip.findMany({ where: { routeId }, take: limit });
    }
    return (this.tripsByRoute.get(routeId) ?? []).slice(0, limit);
  }

  async getTripById(tripId: string): Promise<TripRecord | null> {
    if (this.mode === "postgres" && this.prisma) {
      return this.prisma.trip.findUnique({ where: { id: tripId } });
    }
    return this.trips.get(tripId) ?? null;
  }

  async getTripByShortNameOrId(query: string): Promise<TripRecord | null> {
    const q = query.trim();
    if (!q) return null;
    if (this.mode === "postgres" && this.prisma) {
      return this.prisma.trip.findFirst({
        where: {
          OR: [{ id: q }, { shortName: { equals: q, mode: "insensitive" } }],
        },
      });
    }
    if (this.trips.has(q)) return this.trips.get(q)!;
    const upper = q.toUpperCase();
    for (const t of this.trips.values()) {
      if (t.shortName?.toUpperCase() === upper || t.id.toUpperCase().includes(upper)) return t;
    }
    return null;
  }

  async getStopTimesForTrip(tripId: string): Promise<Array<StopTimeRecord & { stop: StopRecord }>> {
    if (this.mode === "postgres" && this.prisma) {
      const rows = await this.prisma.stopTime.findMany({
        where: { tripId },
        include: { stop: true },
        orderBy: { stopSequence: "asc" },
      });
      return rows.map((r) => ({
        tripId: r.tripId,
        stopId: r.stopId,
        stopSequence: r.stopSequence,
        arrivalTime: r.arrivalTime,
        departureTime: r.departureTime,
        arrivalSeconds: r.arrivalSeconds,
        departureSeconds: r.departureSeconds,
        stopHeadsign: r.stopHeadsign,
        pickupType: r.pickupType,
        dropOffType: r.dropOffType,
        timepoint: r.timepoint,
        stop: r.stop,
      }));
    }

    const list = this.stopTimesByTrip.get(tripId) ?? [];
    const out: Array<StopTimeRecord & { stop: StopRecord }> = [];
    for (const st of list) {
      const stop = this.stops.get(st.stopId);
      if (stop) out.push({ ...st, stop });
    }
    return out;
  }

  getShapePoints(shapeId: string | null | undefined): ShapePoint[] {
    if (!shapeId) return [];
    return this.shapes.get(shapeId) ?? [];
  }

  async isServiceActiveOnDate(serviceId: string, dateInput: string): Promise<boolean> {
    const gtfsDate = toGtfsDate(dateInput);
    if (!gtfsDate) return true;
    const weekday = getWeekdayForGtfsDate(gtfsDate);

    if (this.mode === "postgres" && this.prisma) {
      const y = Number(gtfsDate.slice(0, 4));
      const m = Number(gtfsDate.slice(4, 6)) - 1;
      const d = Number(gtfsDate.slice(6, 8));
      const dateObj = new Date(Date.UTC(y, m, d));

      const exception = await this.prisma.calendarDate.findUnique({
        where: { serviceId_date: { serviceId, date: dateObj } },
      });
      if (exception) {
        return exception.exceptionType === 1;
      }

      const cal = await this.prisma.calendar.findUnique({ where: { serviceId } });
      if (!cal) return false;
      if (dateObj < cal.startDate || dateObj > cal.endDate) return false;
      const flags = [cal.sunday, cal.monday, cal.tuesday, cal.wednesday, cal.thursday, cal.friday, cal.saturday];
      return Boolean(flags[weekday]);
    }

    // Memory mode
    const exc = this.calendarDatesByService.get(serviceId)?.get(gtfsDate);
    if (exc === 1) return true;
    if (exc === 2) return false;

    const cals = this.calendarsByService.get(serviceId);
    if (!cals || cals.length === 0) {
      // If neither calendar nor calendar_dates defines this service, don't drop it silently
      // if the feed relies purely on calendar_dates we already returned false only when calendar exists
      return !this.calendarDatesByService.has(serviceId);
    }

    return cals.some((cal) => {
      if (gtfsDate < cal.startDate || gtfsDate > cal.endDate) return false;
      const flags = [cal.sunday, cal.monday, cal.tuesday, cal.wednesday, cal.thursday, cal.friday, cal.saturday];
      return Boolean(flags[weekday]);
    });
  }

  /**
   * Returns candidate trips serving ANY originStopId BEFORE ANY destStopId in stop_sequence order.
   */
  async findTripsBetweenStops(
    originStopIds: string[],
    destStopIds: string[],
    gtfsDate: string,
    maxResults = 150,
  ): Promise<
    Array<{
      trip: TripRecord;
      route: RouteRecord;
      boarding: StopTimeRecord & { stop: StopRecord };
      alighting: StopTimeRecord & { stop: StopRecord };
      allStopTimes: Array<StopTimeRecord & { stop: StopRecord }>;
    }>
  > {
    if (originStopIds.length === 0 || destStopIds.length === 0) return [];
    const originSet = new Set(originStopIds);
    const destSet = new Set(destStopIds);

    if (this.mode === "postgres" && this.prisma) {
      const originStops = await this.prisma.stopTime.findMany({
        where: { stopId: { in: originStopIds } },
        select: { tripId: true, stopSequence: true },
        take: 3000,
      });
      const destStops = await this.prisma.stopTime.findMany({
        where: { stopId: { in: destStopIds } },
        select: { tripId: true, stopSequence: true },
        take: 3000,
      });

      const destMinSeq = new Map<string, number>();
      for (const d of destStops) {
        const cur = destMinSeq.get(d.tripId);
        // keep max sequence for destination so we can check origin < dest
        if (cur === undefined || d.stopSequence > cur) destMinSeq.set(d.tripId, d.stopSequence);
      }

      const candidateTripIds: string[] = [];
      const seen = new Set<string>();
      for (const o of originStops) {
        const maxDestSeq = destMinSeq.get(o.tripId);
        if (maxDestSeq !== undefined && o.stopSequence < maxDestSeq && !seen.has(o.tripId)) {
          seen.add(o.tripId);
          candidateTripIds.push(o.tripId);
        }
      }

      const out: Array<{
        trip: TripRecord;
        route: RouteRecord;
        boarding: StopTimeRecord & { stop: StopRecord };
        alighting: StopTimeRecord & { stop: StopRecord };
        allStopTimes: Array<StopTimeRecord & { stop: StopRecord }>;
      }> = [];

      const trips = await this.prisma.trip.findMany({
        where: { id: { in: candidateTripIds.slice(0, maxResults * 2) } },
        include: { route: true },
      });

      for (const t of trips) {
        if (out.length >= maxResults) break;
        const active = await this.isServiceActiveOnDate(t.serviceId, gtfsDate);
        if (!active) continue;
        const allStopTimes = await this.getStopTimesForTrip(t.id);
        const boarding = allStopTimes.find((st) => originSet.has(st.stopId));
        if (!boarding) continue;
        const alighting = allStopTimes.find(
          (st) => destSet.has(st.stopId) && st.stopSequence > boarding.stopSequence,
        );
        if (!alighting) continue;
        out.push({
          trip: t,
          route: { ...t.route, category: t.route.category ?? "APSRTC Bus" },
          boarding,
          alighting,
          allStopTimes,
        });
      }
      return out;
    }

    // Memory mode — super fast inverted index intersection
    const destByTrip = new Map<string, number>();
    for (const dId of destStopIds) {
      for (const entry of this.tripsByStop.get(dId) ?? []) {
        const cur = destByTrip.get(entry.tripId);
        if (cur === undefined || entry.stopSequence > cur) {
          destByTrip.set(entry.tripId, entry.stopSequence);
        }
      }
    }

    const seenTrips = new Set<string>();
    const activeCache = new Map<string, boolean>();
    const matches: Array<{
      trip: TripRecord;
      route: RouteRecord;
      boarding: StopTimeRecord & { stop: StopRecord };
      alighting: StopTimeRecord & { stop: StopRecord };
      allStopTimes: Array<StopTimeRecord & { stop: StopRecord }>;
    }> = [];

    for (const oId of originStopIds) {
      for (const entry of this.tripsByStop.get(oId) ?? []) {
        if (seenTrips.has(entry.tripId)) continue;
        const maxDestSeq = destByTrip.get(entry.tripId);
        if (maxDestSeq === undefined || entry.stopSequence >= maxDestSeq) continue;

        seenTrips.add(entry.tripId);
        const trip = this.trips.get(entry.tripId);
        if (!trip) continue;

        let active = activeCache.get(trip.serviceId);
        if (active === undefined) {
          active = await this.isServiceActiveOnDate(trip.serviceId, gtfsDate);
          activeCache.set(trip.serviceId, active);
        }
        if (!active) continue;

        const route = this.routes.get(trip.routeId);
        if (!route) continue;

        const allStopTimes = await this.getStopTimesForTrip(trip.id);
        const boarding = allStopTimes.find((st) => originSet.has(st.stopId));
        if (!boarding) continue;
        const alighting = allStopTimes.find(
          (st) => destSet.has(st.stopId) && st.stopSequence > boarding.stopSequence,
        );
        if (!alighting) continue;

        matches.push({ trip, route, boarding, alighting, allStopTimes });
        if (matches.length >= maxResults) return matches;
      }
    }

    return matches;
  }

  /**
   * Returns upcoming departures at a single stop (used by Nearby Bus Stops).
   */
  async getUpcomingDeparturesAtStop(
    stopId: string,
    gtfsDate: string,
    afterSeconds: number,
    limit = 8,
  ): Promise<
    Array<{
      tripId: string;
      routeId: string;
      serviceName: string;
      category: string;
      headsign: string | null;
      departureSeconds: number;
    }>
  > {
    if (this.mode === "postgres" && this.prisma) {
      const rows = await this.prisma.stopTime.findMany({
        where: {
          stopId,
          departureSeconds: { gte: afterSeconds },
        },
        include: { trip: { include: { route: true } } },
        orderBy: { departureSeconds: "asc" },
        take: limit * 3,
      });
      const out = [];
      for (const r of rows) {
        if (out.length >= limit) break;
        const active = await this.isServiceActiveOnDate(r.trip.serviceId, gtfsDate);
        if (!active || r.departureSeconds === null) continue;
        out.push({
          tripId: r.tripId,
          routeId: r.trip.routeId,
          serviceName: r.trip.route.longName,
          category: r.trip.route.category ?? "APSRTC Bus",
          headsign: r.trip.headsign,
          departureSeconds: r.departureSeconds,
        });
      }
      return out;
    }

    const entries = (this.tripsByStop.get(stopId) ?? [])
      .filter((e) => e.departureSeconds !== null && e.departureSeconds >= afterSeconds)
      .sort((a, b) => (a.departureSeconds ?? 0) - (b.departureSeconds ?? 0));

    const out = [];
    for (const e of entries) {
      if (out.length >= limit) break;
      const trip = this.trips.get(e.tripId);
      if (!trip) continue;
      const active = await this.isServiceActiveOnDate(trip.serviceId, gtfsDate);
      if (!active) continue;
      const route = this.routes.get(trip.routeId);
      out.push({
        tripId: trip.id,
        routeId: trip.routeId,
        serviceName: route?.longName ?? trip.routeId,
        category: route?.category ?? "APSRTC Bus",
        headsign: trip.headsign ?? null,
        departureSeconds: e.departureSeconds!,
      });
    }
    return out;
  }

  async disconnect() {
    if (this.prisma) {
      await this.prisma.$disconnect();
      this.prisma = null;
    }
  }
}
