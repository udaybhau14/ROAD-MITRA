import { describe, expect, it } from "vitest";
import {
  formatDuration,
  formatSecondsTo12Hour,
  formatSecondsToGtfsTime,
  parseGtfsTimeToSeconds,
} from "../src/utils/time.js";

describe("GTFS Time Utilities", () => {
  it("parses standard and past-midnight (>24:00) GTFS times", () => {
    expect(parseGtfsTimeToSeconds("08:30:00")).toBe(30600);
    expect(parseGtfsTimeToSeconds("25:15:30")).toBe(90930);
    expect(parseGtfsTimeToSeconds("bad")).toBeNull();
  });

  it("formats past-midnight seconds cleanly", () => {
    expect(formatSecondsToGtfsTime(90930)).toBe("25:15:30");
    expect(formatSecondsTo12Hour(90900)).toBe("1:15 AM (+1d)");
    expect(formatSecondsTo12Hour(30600)).toBe("8:30 AM");
  });

  it("formats journey durations cleanly", () => {
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(60)).toBe("1h");
    expect(formatDuration(75)).toBe("1h 15m");
  });
});
