import AdmZip from "adm-zip";
import { parse } from "csv-parse/sync";
import fs from "fs";
import path from "path";
import {
  CalendarDateRecord,
  CalendarRecord,
  RouteRecord,
  ShapePoint,
  StopRecord,
  StopTimeRecord,
  TripRecord,
} from "../../types/transit.js";
import { normalizePlaceName } from "../../utils/aliases.js";
import { logInfo, logWarn } from "../../utils/logger.js";
import { parseGtfsTimeToSeconds } from "../../utils/time.js";

export interface ParsedGtfsFeed {
  stops: StopRecord[];
  routes: RouteRecord[];
  calendars: CalendarRecord[];
  calendarDates: CalendarDateRecord[];
  trips: TripRecord[];
  stopTimes: StopTimeRecord[];
  shapes: Map<string, ShapePoint[]>;
  stats: {
    cleanedPastMidnight: number;
    cleanedBackwardTimes: number;
    cleanedDepartureBeforeArrival: number;
  };
}

function readCsvRecords(content: string | null): Record<string, string>[] {
  if (!content) return [];
  const cleaned = content.replace(/^\uFEFF/, ""); // strip UTF-8 BOM
  if (!cleaned.trim()) return [];
  return parse(cleaned, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_quotes: true,
    relax_column_count: true,
  }) as Record<string, string>[];
}

function deriveBusCategory(route: { shortName?: string | null; longName: string; desc?: string | null }): string {
  const haystack = `${route.shortName ?? ""} ${route.longName} ${route.desc ?? ""}`.toUpperCase();
  if (haystack.includes("GARUDA PLUS") || haystack.includes("VOLVO")) return "Garuda Plus";
  if (haystack.includes("GARUDA")) return "Garuda";
  if (haystack.includes("AMARAVATHI") || haystack.includes("AMARAVATI")) return "Amaravathi";
  if (haystack.includes("INDRA")) return "Indra AC";
  if (haystack.includes("SUPER LUXURY") || haystack.includes("S/L")) return "Super Luxury";
  if (haystack.includes("ULTRA DELUXE") || haystack.includes("DELUXE")) return "Ultra Deluxe";
  if (haystack.includes("SAPTHAGIRI")) return "Sapthagiri Express";
  if (haystack.includes("EXPRESS") || haystack.includes("EXP")) return "Express";
  if (haystack.includes("METRO")) return "Metro Express";
  if (haystack.includes("PALLE") || haystack.includes("VELUGU") || haystack.includes("ORD")) {
    return "Palle Velugu";
  }
  if (haystack.includes("CITY")) return "City Service";
  return "APSRTC Bus";
}

function normalizeGtfsDate(raw: string | undefined): string {
  if (!raw) return "";
  return raw.replace(/-/g, "").trim();
}

/**
 * Loads a GTFS feed from either a `.zip` file or a directory containing `.txt` files.
 */
export function parseGtfsSource(sourcePath: string): ParsedGtfsFeed {
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`GTFS source path not found: ${sourcePath}`);
  }

  const isZip = sourcePath.toLowerCase().endsWith(".zip");
  const zip = isZip ? new AdmZip(sourcePath) : null;

  const readEntry = (filename: string): string | null => {
    if (zip) {
      // Handle zips where files are inside a single subfolder
      const exact = zip.getEntry(filename);
      if (exact) return exact.getData().toString("utf8");
      const found = zip
        .getEntries()
        .find((e) => !e.isDirectory && e.entryName.toLowerCase().endsWith(`/${filename.toLowerCase()}`));
      return found ? found.getData().toString("utf8") : null;
    }
    const full = path.join(sourcePath, filename);
    return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : null;
  };

  logInfo("Parsing GTFS stops.txt...");
  const stopsRaw = readCsvRecords(readEntry("stops.txt"));
  const stops: StopRecord[] = [];
  for (const r of stopsRaw) {
    const id = r.stop_id?.trim();
    const name = r.stop_name?.trim();
    const lat = Number(r.stop_lat);
    const lon = Number(r.stop_lon);
    if (!id || !name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    stops.push({
      id,
      code: r.stop_code?.trim() || null,
      name,
      normalizedName: normalizePlaceName(name),
      description: r.stop_desc?.trim() || null,
      lat,
      lon,
      zoneId: r.zone_id?.trim() || null,
      locationType: Number(r.location_type || 0) || 0,
      parentStation: r.parent_station?.trim() || null,
    });
  }

  logInfo("Parsing GTFS routes.txt...");
  const routesRaw = readCsvRecords(readEntry("routes.txt"));
  const routes: RouteRecord[] = [];
  for (const r of routesRaw) {
    const id = r.route_id?.trim();
    if (!id) continue;
    const shortName = r.route_short_name?.trim() || null;
    const longName = r.route_long_name?.trim() || shortName || id;
    const desc = r.route_desc?.trim() || null;
    routes.push({
      id,
      agencyId: r.agency_id?.trim() || null,
      shortName,
      longName,
      description: desc,
      routeType: Number(r.route_type || 3) || 3,
      category: deriveBusCategory({ shortName, longName, desc }),
      color: r.route_color?.trim() || null,
      textColor: r.route_text_color?.trim() || null,
    });
  }

  logInfo("Parsing GTFS calendar.txt & calendar_dates.txt...");
  const calendars: CalendarRecord[] = readCsvRecords(readEntry("calendar.txt"))
    .filter((r) => r.service_id && r.start_date && r.end_date)
    .map((r) => ({
      serviceId: r.service_id.trim(),
      monday: r.monday === "1",
      tuesday: r.tuesday === "1",
      wednesday: r.wednesday === "1",
      thursday: r.thursday === "1",
      friday: r.friday === "1",
      saturday: r.saturday === "1",
      sunday: r.sunday === "1",
      startDate: normalizeGtfsDate(r.start_date),
      endDate: normalizeGtfsDate(r.end_date),
    }));

  const calendarDates: CalendarDateRecord[] = readCsvRecords(readEntry("calendar_dates.txt"))
    .filter((r) => r.service_id && r.date && r.exception_type)
    .map((r) => ({
      serviceId: r.service_id.trim(),
      date: normalizeGtfsDate(r.date),
      exceptionType: Number(r.exception_type),
    }));

  logInfo("Parsing GTFS trips.txt...");
  const trips: TripRecord[] = readCsvRecords(readEntry("trips.txt"))
    .filter((r) => r.trip_id && r.route_id && r.service_id)
    .map((r) => ({
      id: r.trip_id.trim(),
      routeId: r.route_id.trim(),
      serviceId: r.service_id.trim(),
      headsign: r.trip_headsign?.trim() || null,
      shortName: r.trip_short_name?.trim() || null,
      directionId: r.direction_id !== undefined && r.direction_id !== "" ? Number(r.direction_id) : null,
      shapeId: r.shape_id?.trim() || null,
    }));

  logInfo("Parsing GTFS stop_times.txt...");
  const stopTimesRaw = readCsvRecords(readEntry("stop_times.txt"));
  const stopTimes: StopTimeRecord[] = [];
  const stats = {
    cleanedPastMidnight: 0,
    cleanedBackwardTimes: 0,
    cleanedDepartureBeforeArrival: 0,
  };

  for (const r of stopTimesRaw) {
    const tripId = r.trip_id?.trim();
    const stopId = r.stop_id?.trim();
    const stopSequence = Number(r.stop_sequence);
    if (!tripId || !stopId || !Number.isFinite(stopSequence)) continue;

    let arrivalSec = parseGtfsTimeToSeconds(r.arrival_time);
    let departureSec = parseGtfsTimeToSeconds(r.departure_time);
    let arrivalTime = r.arrival_time?.trim() || null;
    let departureTime = r.departure_time?.trim() || null;
    const timepoint = r.timepoint !== undefined && r.timepoint !== "" ? Number(r.timepoint) : 1;

    if (arrivalSec !== null && departureSec !== null && departureSec < arrivalSec) {
      departureSec = arrivalSec;
      departureTime = arrivalTime;
      stats.cleanedDepartureBeforeArrival++;
    }
    if ((arrivalSec !== null && arrivalSec >= 86400) || (departureSec !== null && departureSec >= 86400)) {
      stats.cleanedPastMidnight++;
    }

    stopTimes.push({
      tripId,
      stopId,
      stopSequence,
      arrivalTime,
      departureTime,
      arrivalSeconds: arrivalSec,
      departureSeconds: departureSec,
      stopHeadsign: r.stop_headsign?.trim() || null,
      pickupType: Number(r.pickup_type || 0) || 0,
      dropOffType: Number(r.drop_off_type || 0) || 0,
      timepoint,
    });
  }

  // Group by tripId and detect backward intermediate running times (consistent with reclaimchennai/apsrtc cleanup)
  const byTrip = new Map<string, StopTimeRecord[]>();
  for (const st of stopTimes) {
    const arr = byTrip.get(st.tripId);
    if (arr) arr.push(st);
    else byTrip.set(st.tripId, [st]);
  }
  for (const arr of byTrip.values()) {
    arr.sort((a, b) => a.stopSequence - b.stopSequence);
    let maxSeen = -1;
    for (const st of arr) {
      const t = st.arrivalSeconds ?? st.departureSeconds;
      if (t === null) continue;
      if (t < maxSeen) {
        st.timepoint = 0;
        stats.cleanedBackwardTimes++;
      } else {
        maxSeen = Math.max(maxSeen, st.departureSeconds ?? t);
      }
    }
  }

  logInfo("Parsing GTFS shapes.txt (optional)...");
  const shapes = new Map<string, ShapePoint[]>();
  const shapesContent = readEntry("shapes.txt");
  if (shapesContent) {
    const shapesRaw = readCsvRecords(shapesContent);
    for (const r of shapesRaw) {
      const shapeId = r.shape_id?.trim();
      const lat = Number(r.shape_pt_lat);
      const lon = Number(r.shape_pt_lon);
      const seq = Number(r.shape_pt_sequence);
      if (!shapeId || !Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(seq)) continue;
      const list = shapes.get(shapeId);
      if (list) list.push({ lat, lon, sequence: seq });
      else shapes.set(shapeId, [{ lat, lon, sequence: seq }]);
    }
    for (const list of shapes.values()) {
      list.sort((a, b) => a.sequence - b.sequence);
    }
  } else {
    logWarn("shapes.txt not found in GTFS archive; route polylines will connect ordered stops.");
  }

  logInfo("GTFS parsing complete", {
    stops: stops.length,
    routes: routes.length,
    trips: trips.length,
    stopTimes: stopTimes.length,
    shapes: shapes.size,
    ...stats,
  });

  return { stops, routes, calendars, calendarDates, trips, stopTimes, shapes, stats };
}
