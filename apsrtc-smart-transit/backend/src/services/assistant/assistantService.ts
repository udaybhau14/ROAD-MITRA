import OpenAI from "openai";
import { env } from "../../config/env.js";
import { logWarn } from "../../utils/logger.js";
import { formatDuration } from "../../utils/time.js";
import { TransitStore } from "../gtfs/store.js";
import { JourneyService } from "../journey/journeyService.js";
import { TrackingService } from "../tracking/trackingService.js";
import { getTtsLang, parseUserQuery, SupportedLang } from "./language.js";
import {
  cleanStopLabel,
  formatMainStopsTe,
  toTeluguCategory,
  toTeluguDuration,
  toTeluguFreshness,
  toTeluguPlace,
  toTeluguTime,
} from "./telugu.js";
import { AssistantTools } from "./tools.js";

export interface AssistantChatInput {
  message: string;
  language?: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  userLocation?: { lat: number; lon: number };
  selectedBusId?: string;
}

export interface AssistantChatResult {
  reply: string;
  language: SupportedLang;
  ttsLang: string;
  intent: string;
  mode: "openai" | "deterministic-fallback";
  toolsUsed: string[];
  data: Record<string, unknown> | null;
  openaiAvailable: boolean;
}

const SYSTEM_PROMPT = `You are "APSRTC Smart Assistant", a helpful, concise, multilingual public transport voice assistant for Andhra Pradesh (APSRTC).

STRICT RULES:
1. NEVER invent, guess, or fabricate bus timings, routes, live locations, delays, seat availability, stops, or service numbers.
2. ALWAYS call the provided backend tools to fetch verified transport data before answering any bus, schedule, route, intermediate stops, location, ETA, or stop question.
3. Keep answers concise (2 to 4 short sentences) and natural for voice playback. Avoid markdown tables or symbols.
4. When main intermediate stops are returned (mainStops), mention them clearly (e.g., "via Mangalagiri" / "మంగళగిరి మీదుగా").
5. TELUGU APPROACH: When responding in Telugu, write in natural, polite, spoken Telugu script — use Telugu city names (విజయవాడ, గుంటూరు, మంగళగిరి), Telugu bus types (సూపర్ లగ్జరీ, ఎక్స్‌ప్రెస్, పల్లె వెలుగు), natural spoken times (ఉదయం 8:30 గంటలకు, తెల్లవారుజామున 2:00 గంటలకు, సాయంత్రం 6:15 గంటలకు), and Telugu status terms (లైవ్ GPS, షెడ్యూల్డ్ సమయం, అంచనా సమయం). Understand Telugu Unicode AND Romanized Telugu (Tanglish like "nundi", "eppudu", "madhya stops").
6. Clearly distinguish SCHEDULED, LIVE, ESTIMATED, and UNAVAILABLE. If data is missing, state it honestly.`;

const OPENAI_TOOL_DEFS: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "searchRoutes",
      description: "Search APSRTC bus routes matching a station, route name, or number.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string" },
          category: { type: "string" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "findAvailableBuses",
      description: "Find scheduled or live APSRTC buses between two stations for a given date, including main intermediate stops.",
      parameters: {
        type: "object",
        properties: {
          from: { type: "string" },
          to: { type: "string" },
          date: { type: "string", description: "Optional YYYY-MM-DD" },
          timePreference: { type: "string", description: "morning, afternoon, evening, night, or HH:MM" },
        },
        required: ["from", "to"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getNextBus",
      description: "Get the next available APSRTC bus departing between two stations, including main intermediate stops.",
      parameters: {
        type: "object",
        properties: {
          from: { type: "string" },
          to: { type: "string" },
          date: { type: "string" },
        },
        required: ["from", "to"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getMainStopsBetween",
      description: "Get the main intermediate stops between two APSRTC stations aggregated across verified services.",
      parameters: {
        type: "object",
        properties: {
          from: { type: "string" },
          to: { type: "string" },
          date: { type: "string" },
        },
        required: ["from", "to"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getBusLocation",
      description: "Get the live or last-known GPS position of a specific bus or trip ID.",
      parameters: {
        type: "object",
        properties: { busId: { type: "string" } },
        required: ["busId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getBusETA",
      description: "Get ETA and delay status for a specific bus or trip ID.",
      parameters: {
        type: "object",
        properties: { busId: { type: "string" } },
        required: ["busId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getUpcomingStops",
      description: "Get upcoming or intermediate stops for a specific bus or trip ID.",
      parameters: {
        type: "object",
        properties: { busId: { type: "string" } },
        required: ["busId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "getNearbyStops",
      description: "Find nearby APSRTC bus stops using user latitude and longitude.",
      parameters: {
        type: "object",
        properties: {
          lat: { type: "number" },
          lon: { type: "number" },
          radiusKm: { type: "number" },
        },
        required: ["lat", "lon"],
      },
    },
  },
];

export class AssistantService {
  private readonly tools: AssistantTools;
  private readonly openai: OpenAI | null;

  constructor(
    private readonly store: TransitStore,
    journeyService: JourneyService,
    trackingService: TrackingService,
  ) {
    this.tools = new AssistantTools(store, journeyService, trackingService);
    this.openai = env.OPENAI_API_KEY ? new OpenAI({ apiKey: env.OPENAI_API_KEY }) : null;
  }

  public isOpenAiConfigured(): boolean {
    return Boolean(this.openai);
  }

  private async runTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    switch (name) {
      case "searchRoutes":
        return this.tools.searchRoutes({
          query: String(args.query ?? ""),
          category: args.category ? String(args.category) : undefined,
        });
      case "findAvailableBuses":
        return this.tools.findAvailableBuses({
          from: String(args.from ?? ""),
          to: String(args.to ?? ""),
          date: args.date ? String(args.date) : undefined,
          timePreference: args.timePreference ? String(args.timePreference) : undefined,
        });
      case "getNextBus":
        return this.tools.getNextBus({
          from: String(args.from ?? ""),
          to: String(args.to ?? ""),
          date: args.date ? String(args.date) : undefined,
        });
      case "getMainStopsBetween":
        return this.tools.getMainStopsBetween({
          from: String(args.from ?? ""),
          to: String(args.to ?? ""),
          date: args.date ? String(args.date) : undefined,
        });
      case "getBusLocation":
        return this.tools.getBusLocation({ busId: String(args.busId ?? "") });
      case "getBusETA":
        return this.tools.getBusETA({ busId: String(args.busId ?? "") });
      case "getUpcomingStops":
        return this.tools.getUpcomingStops({ busId: String(args.busId ?? "") });
      case "getNearbyStops":
        return this.tools.getNearbyStops({
          lat: Number(args.lat),
          lon: Number(args.lon),
          radiusKm: args.radiusKm ? Number(args.radiusKm) : undefined,
        });
      default:
        return { error: `Unknown tool: ${name}` };
    }
  }

  async chat(input: AssistantChatInput): Promise<AssistantChatResult> {
    const parsed = parseUserQuery(input.message, input.language);
    const lang = parsed.language;

    if (this.openai) {
      try {
        return await this.runWithOpenAI(input, lang, parsed.intent);
      } catch (err) {
        logWarn("OpenAI call failed; using deterministic grounded fallback.", {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return this.runDeterministicFallback(input, parsed);
  }

  private async runWithOpenAI(
    input: AssistantChatInput,
    lang: SupportedLang,
    intent: string,
  ): Promise<AssistantChatResult> {
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      {
        role: "system",
        content: `${SYSTEM_PROMPT}\nRespond strictly in language: ${lang === "te" ? "Natural spoken Telugu (te-IN script)" : "English (en-IN)"}.${
          input.userLocation ? `\nPassenger GPS: lat=${input.userLocation.lat}, lon=${input.userLocation.lon}.` : ""
        }${input.selectedBusId ? `\nCurrently selected bus/trip ID: ${input.selectedBusId}.` : ""}`,
      },
      ...(input.history ?? []).slice(-6).map((h) => ({ role: h.role, content: h.content })),
      { role: "user", content: input.message },
    ];

    const toolsUsed: string[] = [];
    let lastToolData: Record<string, unknown> | null = null;

    for (let step = 0; step < 3; step++) {
      const completion = await this.openai!.chat.completions.create({
        model: env.OPENAI_MODEL,
        messages,
        tools: OPENAI_TOOL_DEFS,
        tool_choice: "auto",
        temperature: 0.2,
        max_tokens: 320,
      });

      const msg = completion.choices[0]?.message;
      if (!msg) break;

      if (!msg.tool_calls || msg.tool_calls.length === 0) {
        return {
          reply:
            msg.content?.trim() ||
            (lang === "te" ? "క్షమించండి, సరైన సమాధానం అందుబాటులో లేదు." : "Sorry, I could not generate a verified response."),
          language: lang,
          ttsLang: getTtsLang(lang),
          intent,
          mode: "openai",
          toolsUsed,
          data: lastToolData,
          openaiAvailable: true,
        };
      }

      messages.push(msg);
      for (const tc of msg.tool_calls) {
        if (tc.type !== "function") continue;
        const fnName = tc.function.name;
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(tc.function.arguments || "{}");
        } catch {
          args = {};
        }
        const toolResult = await this.runTool(fnName, args);
        toolsUsed.push(fnName);
        lastToolData = { tool: fnName, result: toolResult };
        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(toolResult),
        });
      }
    }

    return {
      reply:
        lang === "te"
          ? "ప్రస్తుతం సరైన రవాణా సమాచారం పొందలేకపోయాము. దయచేసి మళ్లీ ప్రయత్నించండి."
          : "I could not retrieve complete transport information right now. Please try again.",
      language: lang,
      ttsLang: getTtsLang(lang),
      intent,
      mode: "openai",
      toolsUsed,
      data: lastToolData,
      openaiAvailable: true,
    };
  }

  private async runDeterministicFallback(
    input: AssistantChatInput,
    parsed: ReturnType<typeof parseUserQuery>,
  ): Promise<AssistantChatResult> {
    const lang = parsed.language;
    const isTe = lang === "te";
    const summary = await this.store.getSummary();

    if (parsed.intent === "greeting") {
      return {
        reply: isTe
          ? "నమస్కారం! నేను ఏపీఎస్ఆర్టీసీ స్మార్ట్ అసిస్టెంట్. బస్సు సమయాలు, మార్గాల మధ్య ప్రధాన స్టాప్‌లు లేదా బస్సు లైవ్ స్థానం గురించి అడగండి."
          : "Hello! I am the APSRTC Smart Assistant. Ask me about the next bus, main stops between stations, schedules, or live bus locations.",
        language: lang,
        ttsLang: getTtsLang(lang),
        intent: "greeting",
        mode: "deterministic-fallback",
        toolsUsed: [],
        data: null,
        openaiAvailable: this.isOpenAiConfigured(),
      };
    }

    if (parsed.intent === "nearby_stops") {
      if (!input.userLocation) {
        return {
          reply: isTe
            ? "మీ సమీపంలోని బస్సు స్టాప్‌లను చూపించడానికి దయచేసి లోకేషన్ అనుమతిని ఆన్ చేయండి."
            : "Please enable location permission so I can find the nearest APSRTC bus stops around you.",
          language: lang,
          ttsLang: getTtsLang(lang),
          intent: "nearby_stops",
          mode: "deterministic-fallback",
          toolsUsed: [],
          data: null,
          openaiAvailable: this.isOpenAiConfigured(),
        };
      }
      const data = await this.tools.getNearbyStops({
        lat: input.userLocation.lat,
        lon: input.userLocation.lon,
        radiusKm: 5,
      });
      const reply =
        data.count === 0
          ? isTe
            ? "మీ సమీపంలో 5 కిలోమీటర్ల పరిధిలో ధృవీకరించిన బస్సు స్టాప్‌లు కనబడలేదు."
            : "I found no verified APSRTC bus stops within 5 kilometers of your location."
          : isTe
            ? `మీ దగ్గర ${data.count} స్టాప్‌లు ఉన్నాయి. అత్యంత సమీప స్టాప్ ${toTeluguPlace(data.stops[0].name)}, ఇది సుమారు ${data.stops[0].distanceKm} కిలోమీటర్ల దూరంలో ఉంది.`
            : `I found ${data.count} nearby stops. The closest is ${data.stops[0].name}, about ${data.stops[0].distanceKm} km away.`;
      return {
        reply,
        language: lang,
        ttsLang: getTtsLang(lang),
        intent: "nearby_stops",
        mode: "deterministic-fallback",
        toolsUsed: ["getNearbyStops"],
        data: { tool: "getNearbyStops", result: data },
        openaiAvailable: this.isOpenAiConfigured(),
      };
    }

    if (parsed.intent === "bus_location" || parsed.intent === "bus_eta" || parsed.intent === "upcoming_stops") {
      const busId = parsed.busId ?? input.selectedBusId;
      if (!busId) {
        return {
          reply: isTe
            ? "దయచేసి బస్సు నంబర్ లేదా ట్రిప్ ఐడి చెప్పండి. అప్పుడు దాని లైవ్ స్థానం లేదా చేరే సమయం తనిఖీ చేస్తాను."
            : "Please specify a bus number or select a bus from Live Tracking so I can check its location or ETA.",
          language: lang,
          ttsLang: getTtsLang(lang),
          intent: parsed.intent,
          mode: "deterministic-fallback",
          toolsUsed: [],
          data: null,
          openaiAvailable: this.isOpenAiConfigured(),
        };
      }
      if (parsed.intent === "bus_location") {
        const loc = await this.tools.getBusLocation({ busId });
        const reply = !loc.found
          ? isTe
            ? `బస్సు ${busId} కోసం ప్రస్తుతం లైవ్ GPS సమాచారం అందుబాటులో లేదు.`
            : loc.message ?? `No live GPS position found for bus ${busId}.`
          : isTe
            ? `బస్సు ${loc.vehicleLabel ?? loc.vehicleId} చివరిగా ${toTeluguPlace(loc.currentStop ?? loc.nextStop ?? "సూచించిన మార్గం")} వద్ద నమోదైంది. తదుపరి స్టాప్ ${toTeluguPlace(loc.nextStop ?? "అందుబాటులో లేదు")}. స్థితి: ${toTeluguFreshness(loc.freshness ?? "UNAVAILABLE")}.`
            : `Bus ${loc.vehicleLabel ?? loc.vehicleId} was last reported near ${loc.currentStop ?? "its route"}. The next scheduled stop is ${loc.nextStop ?? "unavailable"}. Status: ${loc.freshness}.`;
        return {
          reply,
          language: lang,
          ttsLang: getTtsLang(lang),
          intent: "bus_location",
          mode: "deterministic-fallback",
          toolsUsed: ["getBusLocation"],
          data: { tool: "getBusLocation", result: loc },
          openaiAvailable: this.isOpenAiConfigured(),
        };
      }
      if (parsed.intent === "bus_eta") {
        const eta = await this.tools.getBusETA({ busId });
        const reply = !eta.found
          ? isTe
            ? `బస్సు ${busId} కోసం చేరే సమయం (ETA) సమాచారం లభించలేదు.`
            : eta.message ?? `No ETA information found for bus ${busId}.`
          : "etaNextStopMinutes" in eta && eta.etaNextStopMinutes !== null && eta.etaNextStopMinutes !== undefined
            ? isTe
              ? `తదుపరి స్టాప్ ${toTeluguPlace(eta.nextStop ?? "సమీప స్టాప్")} కు చేరుకోవడానికి సుమారు ${eta.etaNextStopMinutes} నిమిషాలు పడుతుంది. స్థితి: ${toTeluguFreshness(eta.freshness)}.`
              : `Estimated arrival at ${eta.nextStop ?? "the next stop"} is about ${eta.etaNextStopMinutes} minutes (${eta.freshness}).`
            : isTe
              ? `బస్సు ${busId} స్థితి: ${toTeluguFreshness(eta.freshness as "SCHEDULED" | "ESTIMATED")}. లైవ్ GPS అందుబాటులో లేదు.`
              : `Bus ${busId} status is ${eta.freshness}. Live GPS ETA is currently unavailable.`;
        return {
          reply,
          language: lang,
          ttsLang: getTtsLang(lang),
          intent: "bus_eta",
          mode: "deterministic-fallback",
          toolsUsed: ["getBusETA"],
          data: { tool: "getBusETA", result: eta },
          openaiAvailable: this.isOpenAiConfigured(),
        };
      }
      const stops = await this.tools.getUpcomingStops({ busId });
      const rawNames = stops.found && stops.upcomingStops ? stops.upcomingStops.slice(0, 5).map((s) => s.stopName) : [];
      const reply = !stops.found
        ? isTe
          ? `బస్సు ${busId} కోసం రాబోయే స్టాప్‌ల సమాచారం లభించలేదు.`
          : stops.message ?? `No upcoming stops found for bus ${busId}.`
        : isTe
          ? `రాబోయే ప్రధాన స్టాప్‌లు: ${formatMainStopsTe(rawNames)}. స్థితి: ${toTeluguFreshness(stops.freshness ?? "SCHEDULED")}.`
          : `Upcoming stops are ${rawNames.join(", ")}. Data status: ${stops.freshness}.`;
      return {
        reply,
        language: lang,
        ttsLang: getTtsLang(lang),
        intent: "upcoming_stops",
        mode: "deterministic-fallback",
        toolsUsed: ["getUpcomingStops"],
        data: { tool: "getUpcomingStops", result: stops },
        openaiAvailable: this.isOpenAiConfigured(),
      };
    }

    if (parsed.intent === "main_stops") {
      if (!parsed.from || !parsed.to) {
        return {
          reply: isTe
            ? "దయచేసి ఏ రెండు స్టేషన్ల మధ్య ప్రధాన స్టాప్‌లు కావాలో చెప్పండి. ఉదాహరణకు: విజయవాడ మరియు గుంటూరు మధ్య స్టాప్‌లు ఏమిటి?"
            : "Please tell me both stations. For example: What are the main stops between Vijayawada and Guntur?",
          language: lang,
          ttsLang: getTtsLang(lang),
          intent: "main_stops",
          mode: "deterministic-fallback",
          toolsUsed: [],
          data: null,
          openaiAvailable: this.isOpenAiConfigured(),
        };
      }
      const res = await this.tools.getMainStopsBetween({ from: parsed.from, to: parsed.to });
      const fromTe = toTeluguPlace(parsed.from);
      const toTe = toTeluguPlace(parsed.to);
      if (!res.found || res.mainStops.length === 0) {
        return {
          reply: isTe
            ? `${fromTe} నుండి ${toTe} మధ్య ప్రధాన స్టాప్‌ల సమాచారం అందుబాటులో లేదు.`
            : `I found no verified main intermediate stops between ${parsed.from} and ${parsed.to}.`,
          language: lang,
          ttsLang: getTtsLang(lang),
          intent: "main_stops",
          mode: "deterministic-fallback",
          toolsUsed: ["getMainStopsBetween"],
          data: { tool: "getMainStopsBetween", result: res },
          openaiAvailable: this.isOpenAiConfigured(),
        };
      }
      const stopsEn = res.mainStops.map(cleanStopLabel).join(", ");
      const stopsTe = formatMainStopsTe(res.mainStops);
      const reply = isTe
        ? `${toTeluguPlace(res.from)} నుండి ${toTeluguPlace(res.to)} మధ్య ఉన్న ప్రధాన స్టాప్‌లు: ${stopsTe}.`
        : `The main stops between ${res.from} and ${res.to} are: ${stopsEn}.`;
      return {
        reply,
        language: lang,
        ttsLang: getTtsLang(lang),
        intent: "main_stops",
        mode: "deterministic-fallback",
        toolsUsed: ["getMainStopsBetween"],
        data: { tool: "getMainStopsBetween", result: res },
        openaiAvailable: this.isOpenAiConfigured(),
      };
    }

    if (parsed.intent === "next_bus" || parsed.intent === "find_buses") {
      if (!parsed.from || !parsed.to) {
        return {
          reply: isTe
            ? "దయచేసి ప్రారంభ మరియు గమ్య స్థానాల పేర్లు చెప్పండి. ఉదాహరణకు: విజయవాడ నుండి గుంటూరు."
            : "Please tell me both your starting station and destination. For example: from Vijayawada to Guntur.",
          language: lang,
          ttsLang: getTtsLang(lang),
          intent: parsed.intent,
          mode: "deterministic-fallback",
          toolsUsed: [],
          data: null,
          openaiAvailable: this.isOpenAiConfigured(),
        };
      }

      if (!summary.loaded) {
        return {
          reply: isTe
            ? "ప్రస్తుతం APSRTC టైమ్‌టేబుల్ డేటాసెట్ లోడ్ చేయబడలేదు. దయచేసి ముందుగా GTFS డేటాను దిగుమతి చేయండి."
            : "No verified APSRTC timetable dataset is loaded yet on the server. Please run the GTFS fetch/import script to load real schedules.",
          language: lang,
          ttsLang: getTtsLang(lang),
          intent: parsed.intent,
          mode: "deterministic-fallback",
          toolsUsed: [],
          data: { datasetLoaded: false },
          openaiAvailable: this.isOpenAiConfigured(),
        };
      }

      const fromTe = toTeluguPlace(parsed.from);
      const toTe = toTeluguPlace(parsed.to);

      if (parsed.intent === "next_bus") {
        const res = await this.tools.getNextBus({ from: parsed.from, to: parsed.to });
        if (!res.nextBus) {
          return {
            reply: isTe
              ? `${fromTe} నుండి ${toTe} వరకు ఈరోజు రాబోయే ధృవీకరించిన బస్సు సేవలు కనబడలేదు.`
              : `No upcoming verified bus services were found from ${parsed.from} to ${parsed.to} for ${res.date}.`,
            language: lang,
            ttsLang: getTtsLang(lang),
            intent: "next_bus",
            mode: "deterministic-fallback",
            toolsUsed: ["getNextBus"],
            data: { tool: "getNextBus", result: res },
            openaiAvailable: this.isOpenAiConfigured(),
          };
        }
        const nb = res.nextBus;
        const viaEn = nb.mainStops.length > 0 ? ` via ${nb.mainStops.map(cleanStopLabel).join(", ")}` : "";
        const viaTe = nb.mainStops.length > 0 ? ` ఈ బస్సు ${formatMainStopsTe(nb.mainStops)} మీదుగా వెళుతుంది.` : "";
        const reply = isTe
          ? `${fromTe} నుండి ${toTe} వరకు తదుపరి ${toTeluguCategory(nb.category)} బస్సు ${toTeluguTime(nb.departure)} బయలుదేరి, ${toTeluguTime(nb.arrival)} చేరుకుంటుంది. ప్రయాణ సమయం ${toTeluguDuration(nb.durationMinutes)}.${viaTe} స్థితి: ${toTeluguFreshness(nb.freshness)}.`
          : `The next ${nb.freshness.toLowerCase()} service from ${parsed.from} to ${parsed.to} is ${nb.serviceName} (${nb.category}), departing at ${nb.departure} and arriving at ${nb.arrival} (${formatDuration(nb.durationMinutes)})${viaEn}.`;
        return {
          reply,
          language: lang,
          ttsLang: getTtsLang(lang),
          intent: "next_bus",
          mode: "deterministic-fallback",
          toolsUsed: ["getNextBus"],
          data: { tool: "getNextBus", result: res },
          openaiAvailable: this.isOpenAiConfigured(),
        };
      }

      const res = await this.tools.findAvailableBuses({ from: parsed.from, to: parsed.to });
      if (res.services.length === 0) {
        return {
          reply: isTe
            ? `${fromTe} నుండి ${toTe} వరకు ధృవీకరించిన బస్సు సేవలు కనబడలేదు.`
            : `No verified bus services found from ${parsed.from} to ${parsed.to}.`,
          language: lang,
          ttsLang: getTtsLang(lang),
          intent: "find_buses",
          mode: "deterministic-fallback",
          toolsUsed: ["findAvailableBuses"],
          data: { tool: "findAvailableBuses", result: res },
          openaiAvailable: this.isOpenAiConfigured(),
        };
      }
      const first = res.services[0];
      const viaEn = first.mainStops.length > 0 ? ` via ${first.mainStops.map(cleanStopLabel).join(", ")}` : "";
      const viaTe = first.mainStops.length > 0 ? ` ఇది ${formatMainStopsTe(first.mainStops)} మీదుగా వెళుతుంది.` : "";
      const reply = isTe
        ? `${fromTe} నుండి ${toTe} వరకు ${res.totalMatched} బస్సు సేవలు ఉన్నాయి. మొదటి ${toTeluguCategory(first.category)} బస్సు ${toTeluguTime(first.departure)} బయలుదేరి, ${toTeluguTime(first.arrival)} చేరుతుంది.${viaTe} స్థితి: ${toTeluguFreshness(first.freshness)}.`
        : `I found ${res.totalMatched} matching services from ${parsed.from} to ${parsed.to}. The earliest departs at ${first.departure} and arrives at ${first.arrival}${viaEn} (${first.freshness}).`;
      return {
        reply,
        language: lang,
        ttsLang: getTtsLang(lang),
        intent: "find_buses",
        mode: "deterministic-fallback",
        toolsUsed: ["findAvailableBuses"],
        data: { tool: "findAvailableBuses", result: res },
        openaiAvailable: this.isOpenAiConfigured(),
      };
    }

    if (parsed.intent === "search_routes") {
      const q = parsed.from && parsed.to ? `${parsed.from} ${parsed.to}` : parsed.routeQuery ?? input.message;
      const res = await this.tools.searchRoutes({ query: q });
      const reply =
        res.count === 0
          ? isTe
            ? `"${q}" కోసం ధృవీకరించిన రూట్లు కనబడలేదు.`
            : `I found no verified routes matching "${q}".`
          : isTe
            ? `${res.count} రూట్లు లభించాయి. మొదటిది: ${toTeluguPlace(res.routes[0].longName)}.`
            : `I found ${res.count} matching routes, including ${res.routes.slice(0, 3).map((r) => r.longName).join(", ")}.`;
      return {
        reply,
        language: lang,
        ttsLang: getTtsLang(lang),
        intent: "search_routes",
        mode: "deterministic-fallback",
        toolsUsed: ["searchRoutes"],
        data: { tool: "searchRoutes", result: res },
        openaiAvailable: this.isOpenAiConfigured(),
      };
    }

    return {
      reply: isTe
        ? 'నన్ను ఇలా అడగండి: "విజయవాడ నుండి గుంటూరుకు తదుపరి బస్సు ఎప్పుడు?", "విజయవాడ మరియు గుంటూరు మధ్య ప్రధాన స్టాప్‌లు ఏమిటి?" లేదా "Vijayawada nundi Guntur ki next bus eppudu?".'
        : 'Try asking: "When is the next bus from Vijayawada to Guntur?", "Main stops between Vijayawada and Guntur", or "Find nearby bus stops".',
      language: lang,
      ttsLang: getTtsLang(lang),
      intent: "unknown",
      mode: "deterministic-fallback",
      toolsUsed: [],
      data: null,
      openaiAvailable: this.isOpenAiConfigured(),
    };
  }
}
