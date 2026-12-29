import { env } from "../config/env.js";

/**
 * Parse a GTFS time string like "08:30:00" or past-midnight "25:15:30" into seconds from midnight.
 */
export function parseGtfsTimeToSeconds(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = /^(\d{1,3}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] ? Number(match[3]) : 0;
  if (minutes >= 60 || seconds >= 60 || hours < 0) return null;
  return hours * 3600 + minutes * 60 + seconds;
}

/**
 * Format seconds from midnight back to GTFS HH:MM:SS (supports >= 24:00:00).
 */
export function formatSecondsToGtfsTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [
    String(hours).padStart(2, "0"),
    String(minutes).padStart(2, "0"),
    String(seconds).padStart(2, "0"),
  ].join(":");
}

/**
 * Format seconds from midnight as human-readable 12-hour time (e.g., "8:30 AM", "1:15 AM (+1d)").
 */
export function formatSecondsTo12Hour(totalSeconds: number, showNextDay = true): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const dayOffset = Math.floor(safe / 86400);
  const secInDay = safe % 86400;
  const hour24 = Math.floor(secInDay / 3600);
  const minute = Math.floor((secInDay % 3600) / 60);
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const label = `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
  if (showNextDay && dayOffset > 0) {
    return `${label} (+${dayOffset}d)`;
  }
  return label;
}

/**
 * Format a Date in Asia/Kolkata (or configured timezone) as YYYY-MM-DD and current seconds since midnight.
 */
export function getLocalDateTimeParts(date = new Date(), timeZone = env.TRANSIT_TIMEZONE) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const second = Number(get("second"));
  return {
    dateStr: `${year}-${month}-${day}`,
    gtfsDateStr: `${year}${month}${day}`,
    secondsSinceMidnight: hour * 3600 + minute * 60 + second,
  };
}

/**
 * Normalize a YYYY-MM-DD or YYYYMMDD date string to YYYYMMDD.
 */
export function toGtfsDate(dateInput: string): string | null {
  const cleaned = dateInput.trim().replace(/-/g, "");
  if (!/^\d{8}$/.test(cleaned)) return null;
  return cleaned;
}

/**
 * Get weekday index (0 = Sunday .. 6 = Saturday) for a YYYYMMDD string without timezone drift.
 */
export function getWeekdayForGtfsDate(gtfsDate: string): number {
  const y = Number(gtfsDate.slice(0, 4));
  const m = Number(gtfsDate.slice(4, 6)) - 1;
  const d = Number(gtfsDate.slice(6, 8));
  return new Date(Date.UTC(y, m, d)).getUTCDay();
}

/**
 * Build an ISO timestamp (in IST +05:30 offset or UTC approximation) for a GTFS date + seconds.
 */
export function buildServiceDateTimeIso(gtfsDate: string, totalSeconds: number): string {
  const y = Number(gtfsDate.slice(0, 4));
  const m = Number(gtfsDate.slice(4, 6)) - 1;
  const d = Number(gtfsDate.slice(6, 8));
  // Asia/Kolkata is fixed UTC+05:30 (no DST)
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const utcMs = Date.UTC(y, m, d) + totalSeconds * 1000 - istOffsetMs;
  return new Date(utcMs).toISOString();
}

/**
 * Format duration minutes concisely: "1h 15m" or "45 min".
 */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
