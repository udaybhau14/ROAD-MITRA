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
 * Minimal RFC-4180-safe CSV line splitter (avoids allocating a Record object per row).
 */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line.charCodeAt(i);
    if (ch === 34 /* " */) {
      if (inQuotes && line.charCodeAt(i + 1) === 34) {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === 44 /* , */ && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += line[i];
    }
  }
  out.push(cur.trim());
  return out;
}

/**
 * Loads a GTFS feed from either a `.zip` file or a directory containing `.txt` files.
 * Optimized for low RAM usage on large feeds (727k+ stop_times rows).
 */
export function parseGtfsSource(
  sourcePath: string,
  options?: { loadShapes?: boolean },
): ParsedGtfsFeed {
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`GTFS source path not found: ${sourcePath}`);
  }

  const shouldLoadShapes =
    options?.loadShapes ??
    (process.env.GTFS_LOAD_SHAPES
      ? process.env.GTFS_LOAD_SHAPES.toLowerCase() === "true"
      : process.env.NODE_ENV !== "production");

  const isZip = sourcePath.toLowerCase().endsWith(".zip");
  const zip = isZip ? new AdmZip(sourcePath) : null;

  const readEntry = (filename: string): string | null => {
    if (zip) {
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
      shapeId: shouldLoadShapes ? r.shape_id?.trim() || null : null,
    }));

  // Line-by-line streaming parser for stop_times.txt (cuts peak RAM drastically)
  logInfo("Parsing GTFS stop_times.txt...");
  const stopTimes: StopTimeRecord[] = [];
  const stats = {
    cleanedPastMidnight: 0,
    cleanedBackwardTimes: 0,
    cleanedDepartureBeforeArrival: 0,
  };

  let stopTimesContent = readEntry("stop_times.txt");
  if (stopTimesContent) {
    if (stopTimesContent.charCodeAt(0) === 0xfeff) {
      stopTimesContent = stopTimesContent.slice(1);
    }
    const len = stopTimesContent.length;
    let pos = 0;
    const nextLine = (): string | null => {
      if (pos >= len) return null;
      const nl = stopTimesContent!.indexOf("\n", pos);
      const end = nl === -1 ? len : nl;
      let line = stopTimesContent!.slice(pos, end);
      pos = nl === -1 ? len : nl + 1;
      if (line.endsWith("\r")) line = line.slice(0, -1);
      return line;
    };

    const headerLine = nextLine();
    if (headerLine) {
      const cols = splitCsvLine(headerLine);
      const iTrip = cols.indexOf("trip_id");
      const iStop = cols.indexOf("stop_id");
      const iSeq = cols.indexOf("stop_sequence");
      const iArr = cols.indexOf("arrival_time");
      const iDep = cols.indexOf("departure_time");
      const iTp = cols.indexOf("timepoint");

      let line: string | null;
      while ((line = nextLine()) !== null) {
        if (!line) continue;
        const fields = splitCsvLine(line);
        const tripId = iTrip >= 0 ? fields[iTrip] : "";
        const stopId = iStop >= 0 ? fields[iStop] : "";
        const stopSequence = iSeq >= 0 ? Number(fields[iSeq]) : NaN;
        if (!tripId || !stopId || !Number.isFinite(stopSequence)) continue;

        const arrivalSec = iArr >= 0 ? parseGtfsTimeToSeconds(fields[iArr]) : null;
        let departureSec = iDep >= 0 ? parseGtfsTimeToSeconds(fields[iDep]) : null;
        const timepoint = iTp >= 0 && fields[iTp] !== "" ? Number(fields[iTp]) : 1;

        if (arrivalSec !== null && departureSec !== null && departureSec < arrivalSec) {
          departureSec = arrivalSec;
          stats.cleanedDepartureBeforeArrival++;
        }
        if ((arrivalSec !== null && arrivalSec >= 86400) || (departureSec !== null && departureSec >= 86400)) {
          stats.cleanedPastMidnight++;
        }

        stopTimes.push({
          tripId,
          stopId,
          stopSequence,
          arrivalTime: null,
          departureTime: null,
          arrivalSeconds: arrivalSec,
          departureSeconds: departureSec,
          timepoint,
        });
      }
    }
    stopTimesContent = null;
  }

  const shapes = new Map<string, ShapePoint[]>();
  if (shouldLoadShapes) {
    logInfo("Parsing GTFS shapes.txt (optional)...");
    let shapesContent = readEntry("shapes.txt");
    if (shapesContent) {
      if (shapesContent.charCodeAt(0) === 0xfeff) {
        shapesContent = shapesContent.slice(1);
      }
      const len = shapesContent.length;
      let pos = 0;
      const nextLine = (): string | null => {
        if (pos >= len) return null;
        const nl = shapesContent!.indexOf("\n", pos);
        const end = nl === -1 ? len : nl;
        let line = shapesContent!.slice(pos, end);
        pos = nl === -1 ? len : nl + 1;
        if (line.endsWith("\r")) line = line.slice(0, -1);
        return line;
      };
      const headerLine = nextLine();
      if (headerLine) {
        const cols = splitCsvLine(headerLine);
        const iId = cols.indexOf("shape_id");
        const iLat = cols.indexOf("shape_pt_lat");
        const iLon = cols.indexOf("shape_pt_lon");
        const iSeq = cols.indexOf("shape_pt_sequence");
        let line: string | null;
        while ((line = nextLine()) !== null) {
          if (!line) continue;
          const fields = splitCsvLine(line);
          const shapeId = iId >= 0 ? fields[iId] : "";
          const lat = iLat >= 0 ? Number(fields[iLat]) : NaN;
          const lon = iLon >= 0 ? Number(fields[iLon]) : NaN;
          const seq = iSeq >= 0 ? Number(fields[iSeq]) : NaN;
          if (!shapeId || !Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(seq)) continue;
          const list = shapes.get(shapeId);
          if (list) list.push({ lat, lon, sequence: seq });
          else shapes.set(shapeId, [{ lat, lon, sequence: seq }]);
        }
        for (const list of shapes.values()) {
          list.sort((a, b) => a.sequence - b.sequence);
        }
      }
      shapesContent = null;
    } else {
      logWarn("shapes.txt not found in GTFS archive; route polylines will connect ordered stops.");
    }
  } else {
    logInfo("Skipping shapes.txt in low-memory mode (route polylines will connect ordered stops).");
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
