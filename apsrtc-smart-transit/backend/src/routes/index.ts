import { Router } from "express";
import { z } from "zod";
import { assistantLimiter } from "../middleware/rateLimit.js";
import { HttpError } from "../middleware/errorHandler.js";
import { AssistantService } from "../services/assistant/assistantService.js";
import { TransitStore } from "../services/gtfs/store.js";
import { JourneyService } from "../services/journey/journeyService.js";
import { TrackingService } from "../services/tracking/trackingService.js";
import { formatSecondsTo12Hour, getLocalDateTimeParts, toGtfsDate } from "../utils/time.js";

export interface AppDependencies {
  store: TransitStore;
  tracking: TrackingService;
  journey: JourneyService;
  assistant: AssistantService;
}

const POPULAR_SUGGESTIONS = [
  { from: "Vijayawada", to: "Guntur" },
  { from: "Vijayawada", to: "Mangalagiri" },
  { from: "Vijayawada", to: "Visakhapatnam" },
  { from: "Guntur", to: "Vijayawada" },
  { from: "Tirupati", to: "Nellore" },
];

export function createApiRouter(deps: AppDependencies): Router {
  const router = Router();
  const { store, tracking, journey, assistant } = deps;

  // ── Health & Overview ──────────────────────────────────────────────────────
  router.get("/health", async (_req, res, next) => {
    try {
      const dataset = await store.getSummary();
      const feed = tracking.getFeedStatus();
      res.json({
        ok: true,
        service: "APSRTC Smart Transit API",
        timestamp: new Date().toISOString(),
        dataset,
        realtime: feed,
        assistant: {
          openaiConfigured: assistant.isOpenAiConfigured(),
          supportedLanguages: ["en", "te"],
        },
        popularSuggestions: POPULAR_SUGGESTIONS,
      });
    } catch (err) {
      next(err);
    }
  });

  // ── Stops ──────────────────────────────────────────────────────────────────
  router.get("/stops", async (req, res, next) => {
    try {
      const limit = z.coerce.number().int().min(1).max(500).default(100).parse(req.query.limit);
      const offset = z.coerce.number().int().min(0).default(0).parse(req.query.offset);
      const stops = await store.getStops(limit, offset);
      res.json({ ok: true, count: stops.length, data: stops });
    } catch (err) {
      next(err);
    }
  });

  router.get("/stops/search", async (req, res, next) => {
    try {
      const q = z.string().trim().min(1).max(100).parse(req.query.q ?? "");
      const limit = z.coerce.number().int().min(1).max(30).default(12).parse(req.query.limit);
      const stops = await store.searchStops(q, limit);
      res.json({ ok: true, query: q, count: stops.length, data: stops });
    } catch (err) {
      next(err);
    }
  });

  router.get("/stops/nearby", async (req, res, next) => {
    try {
      const lat = z.coerce.number().min(-90).max(90).parse(req.query.lat);
      const lon = z.coerce.number().min(-180).max(180).parse(req.query.lon);
      const radiusKm = z.coerce.number().min(0.2).max(50).default(5).parse(req.query.radiusKm);
      const limit = z.coerce.number().int().min(1).max(40).default(15).parse(req.query.limit);
      const nearby = await store.getNearbyStops(lat, lon, radiusKm, limit);
      const now = getLocalDateTimeParts();

      const enriched = await Promise.all(
        nearby.map(async (s) => {
          const departures = await store.getUpcomingDeparturesAtStop(s.id, now.gtfsDateStr, now.secondsSinceMidnight, 4);
          return {
            ...s,
            upcomingDepartures: departures.map((d) => ({
              tripId: d.tripId,
              routeId: d.routeId,
              serviceName: d.serviceName,
              category: d.category,
              headsign: d.headsign,
              departure: formatSecondsTo12Hour(d.departureSeconds),
              minutesUntil: Math.max(0, Math.round((d.departureSeconds - now.secondsSinceMidnight) / 60)),
            })),
          };
        }),
      );

      res.json({ ok: true, count: enriched.length, data: enriched });
    } catch (err) {
      next(err);
    }
  });

  // ── Routes ─────────────────────────────────────────────────────────────────
  router.get("/routes", async (req, res, next) => {
    try {
      const search = typeof req.query.q === "string" ? req.query.q : undefined;
      const category = typeof req.query.category === "string" ? req.query.category : undefined;
      const limit = z.coerce.number().int().min(1).max(200).default(50).parse(req.query.limit);
      const offset = z.coerce.number().int().min(0).default(0).parse(req.query.offset);
      const [routes, categories] = await Promise.all([
        store.getRoutes({ search, category, limit, offset }),
        store.getRouteCategories(),
      ]);
      res.json({ ok: true, count: routes.length, categories, data: routes });
    } catch (err) {
      next(err);
    }
  });

  router.get("/routes/:id", async (req, res, next) => {
    try {
      const route = await store.getRouteById(req.params.id);
      if (!route) throw new HttpError(404, "Route not found.");
      const trips = await store.getTripsForRoute(route.id, 30);
      const sampleStopTimes = trips[0] ? await store.getStopTimesForTrip(trips[0].id) : [];
      const shape = trips[0] ? store.getShapePoints(trips[0].shapeId) : [];

      res.json({
        ok: true,
        data: {
          route,
          tripCount: trips.length,
          trips: trips.map((t) => ({
            id: t.id,
            headsign: t.headsign,
            shortName: t.shortName,
            directionId: t.directionId,
          })),
          stops: sampleStopTimes.map((st) => ({
            stopId: st.stopId,
            stopName: st.stop.name,
            stopSequence: st.stopSequence,
            lat: st.stop.lat,
            lon: st.stop.lon,
            arrival: st.arrivalSeconds !== null ? formatSecondsTo12Hour(st.arrivalSeconds) : null,
            departure: st.departureSeconds !== null ? formatSecondsTo12Hour(st.departureSeconds) : null,
          })),
          shape: shape.map((p) => [p.lat, p.lon]),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // ── Journey Search & Next Bus ──────────────────────────────────────────────
  router.get("/journeys/search", async (req, res, next) => {
    try {
      const schema = z.object({
        from: z.string().trim().min(1),
        to: z.string().trim().min(1),
        date: z.string().optional(),
        timePreference: z.string().optional(),
        busType: z.string().optional(),
        onlyLive: z.enum(["true", "false"]).optional(),
        onlyWithUpdates: z.enum(["true", "false"]).optional(),
        upcomingOnly: z.enum(["true", "false"]).optional(),
        limit: z.coerce.number().int().min(1).max(100).default(50),
      });
      const q = schema.parse(req.query);
      if (q.date && !toGtfsDate(q.date)) {
        throw new HttpError(400, "Invalid date format. Use YYYY-MM-DD.");
      }
      const result = await journey.searchJourneys({
        from: q.from,
        to: q.to,
        date: q.date,
        timePreference: q.timePreference,
        busType: q.busType,
        onlyLive: q.onlyLive === "true",
        onlyWithUpdates: q.onlyWithUpdates === "true",
        upcomingOnly: q.upcomingOnly === "true",
        limit: q.limit,
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  router.get("/buses/next", async (req, res, next) => {
    try {
      const schema = z.object({
        from: z.string().trim().min(1),
        to: z.string().trim().min(1),
        date: z.string().optional(),
        limit: z.coerce.number().int().min(1).max(20).default(5),
      });
      const q = schema.parse(req.query);
      const result = await journey.getNextBuses(q.from, q.to, q.date, q.limit);
      res.json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  // ── Individual Bus / Trip Details ──────────────────────────────────────────
  router.get("/buses/:id", async (req, res, next) => {
    try {
      const id = req.params.id;
      const vehicle = tracking.getVehicleByIdOrTrip(id);
      const trip = vehicle?.tripId ? await store.getTripById(vehicle.tripId) : await store.getTripByShortNameOrId(id);
      if (!vehicle && !trip) throw new HttpError(404, "Bus or trip not found.");

      const route = trip ? await store.getRouteById(trip.routeId) : null;
      const stopTimes = trip ? await store.getStopTimesForTrip(trip.id) : [];
      const shape = trip ? store.getShapePoints(trip.shapeId) : [];

      res.json({
        ok: true,
        data: {
          vehicle,
          trip,
          route,
          stops: stopTimes.map((st) => ({
            stopId: st.stopId,
            stopName: st.stop.name,
            stopSequence: st.stopSequence,
            lat: st.stop.lat,
            lon: st.stop.lon,
            arrival: st.arrivalSeconds !== null ? formatSecondsTo12Hour(st.arrivalSeconds) : null,
            departure: st.departureSeconds !== null ? formatSecondsTo12Hour(st.departureSeconds) : null,
          })),
          shape: shape.map((p) => [p.lat, p.lon]),
          feedStatus: tracking.getFeedStatus(),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get("/buses/:id/location", (req, res) => {
    const vehicle = tracking.getVehicleByIdOrTrip(req.params.id);
    res.json({
      ok: true,
      found: Boolean(vehicle),
      data: vehicle,
      feedStatus: tracking.getFeedStatus(),
    });
  });

  router.get("/buses/:id/eta", async (req, res, next) => {
    try {
      const vehicle = tracking.getVehicleByIdOrTrip(req.params.id);
      const tripId = vehicle?.tripId ?? (await store.getTripByShortNameOrId(req.params.id))?.id ?? null;
      const tripUpdate = tripId ? tracking.getTripUpdate(tripId) : null;
      res.json({
        ok: true,
        data: {
          busId: req.params.id,
          tripId,
          nextStopName: vehicle?.nextStopName ?? null,
          etaNextStopMinutes: vehicle?.etaNextStopMinutes ?? null,
          delaySeconds: tripUpdate?.delaySeconds ?? vehicle?.delaySeconds ?? null,
          freshness: vehicle?.freshness ?? (tripUpdate ? "ESTIMATED" : "UNAVAILABLE"),
          lastUpdated: vehicle?.feedTimestamp ?? tripUpdate?.feedTimestamp ?? null,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get("/buses/:id/stops", async (req, res, next) => {
    try {
      const vehicle = tracking.getVehicleByIdOrTrip(req.params.id);
      const tripId = vehicle?.tripId ?? (await store.getTripByShortNameOrId(req.params.id))?.id;
      if (!tripId) throw new HttpError(404, "Trip stops not found.");
      const stopTimes = await store.getStopTimesForTrip(tripId);
      const shape = (await store.getTripById(tripId))?.shapeId;
      res.json({
        ok: true,
        tripId,
        stops: stopTimes.map((st) => ({
          stopId: st.stopId,
          stopName: st.stop.name,
          stopSequence: st.stopSequence,
          lat: st.stop.lat,
          lon: st.stop.lon,
          arrival: st.arrivalSeconds !== null ? formatSecondsTo12Hour(st.arrivalSeconds) : null,
          departure: st.departureSeconds !== null ? formatSecondsTo12Hour(st.departureSeconds) : null,
        })),
        shape: store.getShapePoints(shape).map((p) => [p.lat, p.lon]),
      });
    } catch (err) {
      next(err);
    }
  });

  // ── Live Tracking Feed ─────────────────────────────────────────────────────
  router.get("/tracking/vehicles", (req, res) => {
    const routeId = typeof req.query.routeId === "string" ? req.query.routeId : undefined;
    const tripId = typeof req.query.tripId === "string" ? req.query.tripId : undefined;
    const search = typeof req.query.q === "string" ? req.query.q : undefined;
    const limit = typeof req.query.limit === "string" ? Number(req.query.limit) : 300;
    const vehicles = tracking.getVehicles({ routeId, tripId, search, limit });
    res.json({
      ok: true,
      feedStatus: tracking.getFeedStatus(),
      count: vehicles.length,
      data: vehicles,
    });
  });

  // ── AI Voice Assistant ─────────────────────────────────────────────────────
  router.get("/assistant/health", (_req, res) => {
    res.json({
      ok: true,
      openaiConfigured: assistant.isOpenAiConfigured(),
      mode: assistant.isOpenAiConfigured() ? "openai" : "deterministic-fallback",
      supportedLanguages: ["en", "te"],
      tools: [
        "searchRoutes",
        "findAvailableBuses",
        "getNextBus",
        "getBusLocation",
        "getBusETA",
        "getUpcomingStops",
        "getNearbyStops",
      ],
    });
  });

  const chatBodySchema = z.object({
    message: z.string().trim().min(1).max(1000),
    language: z.enum(["en", "te", "en-IN", "te-IN"]).optional(),
    history: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().max(1000),
        }),
      )
      .max(12)
      .optional(),
    userLocation: z
      .object({
        lat: z.number().min(-90).max(90),
        lon: z.number().min(-180).max(180),
      })
      .optional(),
    selectedBusId: z.string().max(100).optional(),
  });

  router.post("/assistant/chat", assistantLimiter, async (req, res, next) => {
    try {
      const body = chatBodySchema.parse(req.body);
      const result = await assistant.chat(body);
      res.json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  router.post("/assistant/voice", assistantLimiter, async (req, res, next) => {
    try {
      const voiceSchema = chatBodySchema.extend({
        transcript: z.string().trim().min(1).max(1000).optional(),
      }).omit({ message: true });
      const parsed = voiceSchema.extend({
        message: z.string().trim().min(1).max(1000).optional(),
      }).parse(req.body);
      const text = parsed.transcript ?? parsed.message;
      if (!text) {
        throw new HttpError(400, "Provide a voice transcript or message.");
      }
      const result = await assistant.chat({
        message: text,
        language: parsed.language,
        history: parsed.history,
        userLocation: parsed.userLocation,
        selectedBusId: parsed.selectedBusId,
      });
      res.json({ ok: true, transcript: text, ...result });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
