import { PrismaClient } from "@prisma/client";
import { ParsedGtfsFeed } from "./parser.js";
import { logInfo } from "../../utils/logger.js";

function toDateObj(gtfsDate: string): Date {
  const y = Number(gtfsDate.slice(0, 4));
  const m = Number(gtfsDate.slice(4, 6)) - 1;
  const d = Number(gtfsDate.slice(6, 8));
  return new Date(Date.UTC(y, m, d));
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

/**
 * Idempotently imports a parsed GTFS feed into PostgreSQL using Prisma batch operations.
 * Preserves original GTFS IDs and handles past-24:00 times and calendar exceptions.
 */
export async function importGtfsIntoPostgres(prisma: PrismaClient, feed: ParsedGtfsFeed) {
  logInfo("Importing GTFS Stops into PostgreSQL...", { count: feed.stops.length });
  for (const batch of chunk(feed.stops, 1000)) {
    await prisma.stop.createMany({
      data: batch.map((s) => ({
        id: s.id,
        code: s.code ?? null,
        name: s.name,
        normalizedName: s.normalizedName,
        description: s.description ?? null,
        lat: s.lat,
        lon: s.lon,
        zoneId: s.zoneId ?? null,
        locationType: s.locationType ?? 0,
        parentStation: s.parentStation ?? null,
      })),
      skipDuplicates: true,
    });
  }

  logInfo("Importing GTFS Routes into PostgreSQL...", { count: feed.routes.length });
  for (const batch of chunk(feed.routes, 1000)) {
    await prisma.route.createMany({
      data: batch.map((r) => ({
        id: r.id,
        agencyId: r.agencyId ?? null,
        shortName: r.shortName ?? null,
        longName: r.longName,
        description: r.description ?? null,
        routeType: r.routeType,
        category: r.category,
        color: r.color ?? null,
        textColor: r.textColor ?? null,
      })),
      skipDuplicates: true,
    });
  }

  // Ensure all referenced serviceIds exist
  const serviceIds = new Set<string>();
  feed.calendars.forEach((c) => serviceIds.add(c.serviceId));
  feed.calendarDates.forEach((c) => serviceIds.add(c.serviceId));
  feed.trips.forEach((t) => serviceIds.add(t.serviceId));

  logInfo("Importing GTFS Services into PostgreSQL...", { count: serviceIds.size });
  for (const batch of chunk(Array.from(serviceIds), 1000)) {
    await prisma.service.createMany({
      data: batch.map((id) => ({ id })),
      skipDuplicates: true,
    });
  }

  logInfo("Importing GTFS Calendars...", { count: feed.calendars.length });
  for (const batch of chunk(feed.calendars, 500)) {
    await prisma.calendar.createMany({
      data: batch.map((c) => ({
        serviceId: c.serviceId,
        monday: c.monday,
        tuesday: c.tuesday,
        wednesday: c.wednesday,
        thursday: c.thursday,
        friday: c.friday,
        saturday: c.saturday,
        sunday: c.sunday,
        startDate: toDateObj(c.startDate),
        endDate: toDateObj(c.endDate),
      })),
      skipDuplicates: true,
    });
  }

  logInfo("Importing GTFS Calendar Dates...", { count: feed.calendarDates.length });
  for (const batch of chunk(feed.calendarDates, 1000)) {
    await prisma.calendarDate.createMany({
      data: batch.map((cd) => ({
        serviceId: cd.serviceId,
        date: toDateObj(cd.date),
        exceptionType: cd.exceptionType,
      })),
      skipDuplicates: true,
    });
  }

  logInfo("Importing GTFS Trips...", { count: feed.trips.length });
  for (const batch of chunk(feed.trips, 1000)) {
    await prisma.trip.createMany({
      data: batch.map((t) => ({
        id: t.id,
        routeId: t.routeId,
        serviceId: t.serviceId,
        headsign: t.headsign ?? null,
        shortName: t.shortName ?? null,
        directionId: t.directionId ?? null,
        shapeId: t.shapeId ?? null,
      })),
      skipDuplicates: true,
    });
  }

  logInfo("Importing GTFS StopTimes...", { count: feed.stopTimes.length });
  for (const batch of chunk(feed.stopTimes, 2500)) {
    await prisma.stopTime.createMany({
      data: batch.map((st) => ({
        tripId: st.tripId,
        stopId: st.stopId,
        stopSequence: st.stopSequence,
        arrivalTime: st.arrivalTime,
        departureTime: st.departureTime,
        arrivalSeconds: st.arrivalSeconds,
        departureSeconds: st.departureSeconds,
        stopHeadsign: st.stopHeadsign ?? null,
        pickupType: st.pickupType ?? 0,
        dropOffType: st.dropOffType ?? 0,
        timepoint: st.timepoint ?? 1,
      })),
      skipDuplicates: true,
    });
  }

  logInfo("PostgreSQL GTFS import complete!");
}
