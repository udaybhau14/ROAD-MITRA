import { describe, expect, it } from "vitest";
import { AssistantService } from "../src/services/assistant/assistantService.js";
import { detectLanguage, extractPlacesFromText, parseUserQuery } from "../src/services/assistant/language.js";
import { TransitStore } from "../src/services/gtfs/store.js";
import { JourneyService } from "../src/services/journey/journeyService.js";
import { TrackingService } from "../src/services/tracking/trackingService.js";
import { ParsedGtfsFeed } from "../src/services/gtfs/parser.js";

function buildFixtureFeed(): ParsedGtfsFeed {
  return {
    stops: [
      { id: "VJA", name: "Vijayawada", normalizedName: "VIJAYAWADA", lat: 16.5062, lon: 80.648 },
      { id: "MGL", name: "Mangalagiri", normalizedName: "MANGALAGIRI", lat: 16.4307, lon: 80.568 },
      { id: "GNT", name: "Guntur", normalizedName: "GUNTUR", lat: 16.3067, lon: 80.4365 },
    ],
    routes: [
      {
        id: "R1",
        shortName: "EXP-1",
        longName: "Vijayawada - Guntur Express",
        routeType: 3,
        category: "Express",
      },
      {
        id: "R2",
        shortName: "PV-2",
        longName: "Guntur - Vijayawada Palle Velugu",
        routeType: 3,
        category: "Palle Velugu",
      },
    ],
    calendars: [
      {
        serviceId: "DAILY",
        monday: true,
        tuesday: true,
        wednesday: true,
        thursday: true,
        friday: true,
        saturday: true,
        sunday: true,
        startDate: "20200101",
        endDate: "20351231",
      },
    ],
    calendarDates: [],
    trips: [
      { id: "T1", routeId: "R1", serviceId: "DAILY", headsign: "Guntur", shortName: "101" },
      { id: "T2", routeId: "R2", serviceId: "DAILY", headsign: "Vijayawada", shortName: "202" },
    ],
    stopTimes: [
      { tripId: "T1", stopId: "VJA", stopSequence: 1, arrivalTime: "08:30:00", departureTime: "08:30:00", arrivalSeconds: 30600, departureSeconds: 30600, timepoint: 1 },
      { tripId: "T1", stopId: "MGL", stopSequence: 2, arrivalTime: "09:00:00", departureTime: "09:02:00", arrivalSeconds: 32400, departureSeconds: 32520, timepoint: 1 },
      { tripId: "T1", stopId: "GNT", stopSequence: 3, arrivalTime: "09:45:00", departureTime: "09:45:00", arrivalSeconds: 35100, departureSeconds: 35100, timepoint: 1 },
      { tripId: "T2", stopId: "GNT", stopSequence: 1, arrivalTime: "10:00:00", departureTime: "10:00:00", arrivalSeconds: 36000, departureSeconds: 36000, timepoint: 1 },
      { tripId: "T2", stopId: "VJA", stopSequence: 2, arrivalTime: "11:15:00", departureTime: "11:15:00", arrivalSeconds: 40500, departureSeconds: 40500, timepoint: 1 },
    ],
    shapes: new Map(),
    stats: { cleanedPastMidnight: 0, cleanedBackwardTimes: 0, cleanedDepartureBeforeArrival: 0 },
  };
}

describe("Journey Engine & Stop Ordering", () => {
  it("finds Vijayawada -> Guntur with intermediate stop Mangalagiri and validates origin before destination", async () => {
    const store = new TransitStore();
    store.loadFromParsedFeed(buildFixtureFeed(), "unit-test-fixture");
    const tracking = new TrackingService(store);
    const journey = new JourneyService(store, tracking);

    const res = await journey.searchJourneys({ from: "Vijayawada", to: "Guntur", date: "2026-12-29" });
    expect(res.services.length).toBe(1);
    expect(res.services[0].tripId).toBe("T1");
    expect(res.services[0].intermediateStops.map((s) => s.stopName)).toEqual([
      "Vijayawada",
      "Mangalagiri",
      "Guntur",
    ]);
    expect(res.services[0].durationMinutes).toBe(75);
    expect(res.services[0].freshness).toBe("SCHEDULED");
  });

  it("finds Guntur -> Vijayawada and does not return reverse trip T1", async () => {
    const store = new TransitStore();
    store.loadFromParsedFeed(buildFixtureFeed(), "unit-test-fixture");
    const tracking = new TrackingService(store);
    const journey = new JourneyService(store, tracking);

    const res = await journey.searchJourneys({ from: "Guntur", to: "Vijayawada", date: "2026-12-29" });
    expect(res.services.length).toBe(1);
    expect(res.services[0].tripId).toBe("T2");
  });

  it("returns empty with honest message for invalid stations", async () => {
    const store = new TransitStore();
    store.loadFromParsedFeed(buildFixtureFeed(), "unit-test-fixture");
    const tracking = new TrackingService(store);
    const journey = new JourneyService(store, tracking);

    const res = await journey.searchJourneys({ from: "Atlantis", to: "Nowhere", date: "2026-12-29" });
    expect(res.services.length).toBe(0);
    expect(res.message).toBe("No verified bus services found for this journey.");
  });

  it("handles Telugu language detection, place extraction, and grounded assistant responses", async () => {
    expect(detectLanguage("విజయవాడ నుండి గుంటూరుకు తదుపరి బస్సు ఎప్పుడు ఉంది?")).toBe("te");
    expect(extractPlacesFromText("విజయవాడ నుండి గుంటూరుకు తదుపరి బస్సు ఎప్పుడు ఉంది?")).toEqual({
      from: "Vijayawada",
      to: "Guntur",
    });

    const parsed = parseUserQuery("When is the next bus from Bezawada to Guntur?");
    expect(parsed.intent).toBe("next_bus");
    expect(parsed.from).toBe("Vijayawada");
    expect(parsed.to).toBe("Guntur");

    const store = new TransitStore();
    store.loadFromParsedFeed(buildFixtureFeed(), "unit-test-fixture");
    const tracking = new TrackingService(store);
    const journey = new JourneyService(store, tracking);
    const assistant = new AssistantService(store, journey, tracking);

    const enReply = await assistant.chat({ message: "Show buses from Vijayawada to Guntur" });
    expect(enReply.language).toBe("en");
    expect(enReply.toolsUsed).toContain("findAvailableBuses");
    expect(enReply.reply).toContain("8:30 AM");

    const teReply = await assistant.chat({ message: "గుంటూరు నుండి విజయవాడ బస్సులు చూపించు" });
    expect(teReply.language).toBe("te");
    expect(teReply.ttsLang).toBe("te-IN");
    expect(teReply.toolsUsed).toContain("findAvailableBuses");
    expect(teReply.reply).toContain("గుంటూరు");
    expect(teReply.reply).toContain("విజయవాడ");
    expect(teReply.reply).toContain("ఉదయం 10:00 గంటలకు");
    expect(teReply.reply).toContain("పల్లె వెలుగు");

    // Tanglish detection & parsing
    const tanglish = parseUserQuery("Vijayawada nundi Guntur ki next bus eppudu?");
    expect(tanglish.language).toBe("te");
    expect(tanglish.intent).toBe("next_bus");
    expect(tanglish.from).toBe("Vijayawada");
    expect(tanglish.to).toBe("Guntur");

    // Main intermediate stops intent in English and Telugu
    const stopsEn = await assistant.chat({ message: "Main stops between Vijayawada and Guntur" });
    expect(stopsEn.intent).toBe("main_stops");
    expect(stopsEn.toolsUsed).toContain("getMainStopsBetween");
    expect(stopsEn.reply).toContain("Mangalagiri");

    const stopsTe = await assistant.chat({ message: "విజయవాడ మరియు గుంటూరు మధ్య ప్రధాన స్టాప్‌లు ఏమిటి?" });
    expect(stopsTe.language).toBe("te");
    expect(stopsTe.intent).toBe("main_stops");
    expect(stopsTe.toolsUsed).toContain("getMainStopsBetween");
    expect(stopsTe.reply).toContain("మంగళగిరి");
  });
});
