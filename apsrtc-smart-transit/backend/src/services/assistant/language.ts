import { TELUGU_PLACE_MAP } from "../../utils/aliases.js";

export type SupportedLang = "en" | "te";

/**
 * Common Romanized Telugu (Tanglish/Tenglish) keywords spoken or typed by passengers.
 */
const TANGLISH_KEYWORDS = [
  "nundi",
  "nunchi",
  "eppudu",
  "ekkada",
  "bussu",
  "bussulu",
  "cheppu",
  "cheppandi",
  "chupinchu",
  "chupinchandi",
  "daggarlo",
  "daggara",
  "samipam",
  "madhya",
  "pradhana",
  "stopulu",
  "thadupari",
  "taruvatha",
  "veluthundi",
  "cheruthundi",
  "unnaya",
  "unnada",
  "namaskaram",
];

export function isTanglish(text: string): boolean {
  const lower = text.toLowerCase();
  const tokens = lower.split(/[^a-z]+/).filter(Boolean);
  let hits = 0;
  for (const t of tokens) {
    if (TANGLISH_KEYWORDS.includes(t)) hits++;
  }
  return hits >= 1;
}

export function detectLanguage(text: string, hint?: string): SupportedLang {
  // Always honor Telugu Unicode script
  if (/[\u0C00-\u0C7F]/.test(text)) return "te";
  // Honor Romanized Telugu (Tanglish)
  if (isTanglish(text)) return "te";
  if (hint === "te" || hint === "te-IN") return "te";
  return "en";
}

export function getTtsLang(lang: SupportedLang): string {
  return lang === "te" ? "te-IN" : "en-IN";
}

export type ParsedIntent =
  | "next_bus"
  | "find_buses"
  | "main_stops"
  | "bus_location"
  | "bus_eta"
  | "upcoming_stops"
  | "nearby_stops"
  | "search_routes"
  | "greeting"
  | "unknown";

export interface ExtractedQuery {
  language: SupportedLang;
  intent: ParsedIntent;
  from?: string;
  to?: string;
  busId?: string;
  routeQuery?: string;
  isTanglish?: boolean;
}

const KNOWN_EN_CITIES = Array.from(new Set(Object.values(TELUGU_PLACE_MAP))).sort(
  (a, b) => b.length - a.length,
);

const EN_ALIAS_PAIRS: Array<[string, string]> = [
  ["vizag", "Visakhapatnam"],
  ["bezawada", "Vijayawada"],
  ["rajahmundry", "Rajamahendravaram"],
  ["cuddapah", "Kadapa"],
  ["ananthapur", "Anantapur"],
  ["bengaluru", "Bangalore"],
];

/**
 * Extracts origin/destination places from English, Telugu script, OR Tanglish speech/text.
 */
export function extractPlacesFromText(text: string): { from?: string; to?: string } {
  const lower = text.toLowerCase();

  // 1. Telugu script pattern: "X నుండి Y కు/కి/మధ్య"
  const tePattern = /([\u0C00-\u0C7F]+)\s*(?:నుండి|నుంచి)\s*([\u0C00-\u0C7F]+?)(?:కు|కి|వరకు|మధ్య)?(?:\s|$|\?|\.)/u;
  const teMatch = tePattern.exec(text);
  if (teMatch) {
    const rawFrom = teMatch[1].trim();
    const rawTo = teMatch[2].replace(/(?:కు|కి|వరకు|మధ్య)$/, "").trim();
    const from = TELUGU_PLACE_MAP[rawFrom] ?? rawFrom;
    const to = TELUGU_PLACE_MAP[rawTo] ?? rawTo;
    return { from, to };
  }

  // 1b. Telugu "X మరియు Y మధ్య" (between X and Y)
  const teBetween = /([\u0C00-\u0C7F]+)\s*(?:మరియు|-)\s*([\u0C00-\u0C7F]+?)\s*మధ్య/u.exec(text);
  if (teBetween) {
    const from = TELUGU_PLACE_MAP[teBetween[1].trim()] ?? teBetween[1].trim();
    const to = TELUGU_PLACE_MAP[teBetween[2].trim()] ?? teBetween[2].trim();
    return { from, to };
  }

  // 1c. Tanglish pattern: "X nundi Y ki/ku/madhya" or "X nunchi Y ki/ku"
  const tanglishPattern = /.*\b([a-zA-Z]{3,24})\s+(?:nundi|nunchi)\s+([a-zA-Z]{3,24})(?:ki|ku)?(?:\s|$|\?|\.)/i.exec(text);
  if (tanglishPattern) {
    const f = tanglishPattern[1].trim();
    const t = tanglishPattern[2].replace(/(?:ki|ku)$/i, "").trim();
    if (f.length >= 3 && t.length >= 3) {
      return { from: normalizeAliasCity(f), to: normalizeAliasCity(t) };
    }
  }

  // 2. English "between X and Y"
  const betweenMatch = /.*\bbetween\s+([a-zA-Z][a-zA-Z\s]{1,26}?)\s+and\s+([a-zA-Z][a-zA-Z\s]{1,26}?)(?:\s+(?:stops|main|major|bus|buses|route|routes|\?)|[?.!,]|$)/i.exec(text);
  if (betweenMatch) {
    const f = betweenMatch[1].trim();
    const t = betweenMatch[2].trim();
    if (f.length >= 3 && t.length >= 3) {
      return { from: normalizeAliasCity(f), to: normalizeAliasCity(t) };
    }
  }

  // 3. English explicit "from X to Y"
  const explicitFromTo = /.*\bfrom\s+([a-zA-Z][a-zA-Z\s]{1,28}?)\s+to\s+([a-zA-Z][a-zA-Z\s]{1,28}?)(?:\s+(?:today|tomorrow|now|bus|buses|please|at|next|timing|timings|schedule|main|stops|in|on|\?)|[?.!,]|$)/i.exec(
    text,
  );
  if (explicitFromTo) {
    const f = explicitFromTo[1].trim();
    const t = explicitFromTo[2].trim();
    if (f.length >= 3 && t.length >= 3) {
      return { from: normalizeAliasCity(f), to: normalizeAliasCity(t) };
    }
  }

  // 4. Compact English "X to Y"
  const enPattern = /([a-zA-Z][a-zA-Z\s]{1,28}?)\s+to\s+([a-zA-Z][a-zA-Z\s]{1,28}?)(?:\s+(?:today|tomorrow|now|bus|buses|please|at|next|timing|timings|schedule|main|stops|in|on|\?)|[?.!,]|$)/i;
  const enMatch = enPattern.exec(text);
  if (enMatch) {
    const stopWords = new Set([
      "show", "find", "list", "give", "me", "are", "there", "any", "is", "the", "next", "when",
      "buses", "bus", "routes", "route", "travel", "going", "between", "from", "please", "what",
      "time", "want", "need", "check", "tell", "about", "upcoming", "direct", "available", "main", "stops",
    ]);
    const stripLeading = (s: string) => {
      const tokens = s.trim().split(/\s+/);
      let i = 0;
      while (i < tokens.length && stopWords.has(tokens[i].toLowerCase())) i++;
      return tokens.slice(i).join(" ").trim();
    };
    const f = stripLeading(enMatch[1]);
    const t = stripLeading(enMatch[2]);
    if (f.length >= 3 && t.length >= 3) {
      return { from: normalizeAliasCity(f), to: normalizeAliasCity(t) };
    }
  }

  // 5. Fallback: scan mentions of Telugu or English known cities in order of appearance
  const mentions: Array<{ index: number; name: string }> = [];
  for (const [te, en] of Object.entries(TELUGU_PLACE_MAP)) {
    const idx = text.indexOf(te);
    if (idx !== -1) mentions.push({ index: idx, name: en });
  }
  for (const city of KNOWN_EN_CITIES) {
    const idx = lower.indexOf(city.toLowerCase());
    if (idx !== -1) mentions.push({ index: idx, name: city });
  }
  for (const [alias, canonical] of EN_ALIAS_PAIRS) {
    const idx = lower.indexOf(alias);
    if (idx !== -1) mentions.push({ index: idx, name: canonical });
  }

  mentions.sort((a, b) => a.index - b.index);
  const unique: string[] = [];
  for (const m of mentions) {
    if (!unique.includes(m.name)) unique.push(m.name);
  }
  if (unique.length >= 2) return { from: unique[0], to: unique[1] };
  if (unique.length === 1) return { from: unique[0] };
  return {};
}

function normalizeAliasCity(value: string): string {
  const low = value.toLowerCase().trim();
  const hit = EN_ALIAS_PAIRS.find(([a]) => a === low);
  if (hit) return hit[1];
  return value.trim();
}

export function extractBusIdentifier(text: string): string | undefined {
  const regMatch = /\b(AP\s*\d{2}\s*[A-Z]{1,2}\s*\d{3,4})\b/i.exec(text);
  if (regMatch) return regMatch[1].replace(/\s+/g, "").toUpperCase();
  const serviceMatch = /\b(?:bus|service|number|no\.?|trip)\s*[:#]?\s*([A-Z0-9_-]{2,18})\b/i.exec(text);
  if (
    serviceMatch &&
    !["is", "to", "from", "at", "now", "stop", "stops", "near", "here", "the", "my", "eppudu", "ekkada"].includes(
      serviceMatch[1].toLowerCase(),
    )
  ) {
    return serviceMatch[1];
  }
  return undefined;
}

export function parseUserQuery(text: string, langHint?: string): ExtractedQuery {
  const tanglish = isTanglish(text);
  const language = detectLanguage(text, langHint);
  const lower = text.toLowerCase();
  const { from, to } = extractPlacesFromText(text);
  const busId = extractBusIdentifier(text);

  if (/^(hi|hello|hey|namaste|namaskaram|నమస్కారం|హలో)\b/i.test(text.trim())) {
    return { language, intent: "greeting", isTanglish: tanglish };
  }

  // Dedicated main intermediate stops intent (EN / TE / Tanglish)
  if (
    (from && to) &&
    (lower.includes("main stop") ||
      lower.includes("major stop") ||
      lower.includes("stops between") ||
      lower.includes("intermediate stop") ||
      lower.includes("in between") ||
      lower.includes("via ") ||
      lower.includes("madhya") ||
      lower.includes("pradhana") ||
      text.includes("ప్రధాన స్టాప్") ||
      text.includes("మధ్య స్టాప్") ||
      text.includes("మధ్యలో") ||
      text.includes("ఏ స్టాప్"))
  ) {
    return { language, intent: "main_stops", from, to, isTanglish: tanglish };
  }

  if (
    lower.includes("nearby") ||
    lower.includes("near me") ||
    lower.includes("closest stop") ||
    lower.includes("daggarlo") ||
    lower.includes("daggara") ||
    text.includes("దగ్గర") ||
    text.includes("సమీప")
  ) {
    return { language, intent: "nearby_stops", from, to, isTanglish: tanglish };
  }

  if (
    lower.includes("where is") ||
    lower.includes("current location") ||
    lower.includes("live location") ||
    lower.includes("track") ||
    lower.includes("ekkada") ||
    text.includes("ఎక్కడ ఉంది") ||
    text.includes("లైవ్")
  ) {
    return { language, intent: "bus_location", busId, from, to, isTanglish: tanglish };
  }

  if (
    lower.includes("eta") ||
    lower.includes("how long") ||
    lower.includes("when will it reach") ||
    lower.includes("delay") ||
    lower.includes("cheruthundi") ||
    text.includes("ఎప్పుడు చేరుతుంది") ||
    text.includes("ఆలస్యం")
  ) {
    return { language, intent: "bus_eta", busId, from, to, isTanglish: tanglish };
  }

  if (
    lower.includes("upcoming stop") ||
    lower.includes("next stop") ||
    lower.includes("intermediate") ||
    text.includes("తదుపరి స్టాప్") ||
    text.includes("స్టాప్‌లు")
  ) {
    return { language, intent: "upcoming_stops", busId, from, to, isTanglish: tanglish };
  }

  if (
    lower.includes("next bus") ||
    lower.includes("upcoming bus") ||
    lower.includes("when is the next") ||
    lower.includes("eppudu") ||
    lower.includes("thadupari") ||
    lower.includes("taruvatha") ||
    text.includes("తదుపరి బస్సు") ||
    text.includes("తర్వాత బస్సు") ||
    text.includes("ఎప్పుడు")
  ) {
    return { language, intent: "next_bus", from, to, isTanglish: tanglish };
  }

  if (from && to) {
    if (lower.includes("route") && !lower.includes("bus")) {
      return { language, intent: "search_routes", from, to, isTanglish: tanglish };
    }
    return { language, intent: "find_buses", from, to, isTanglish: tanglish };
  }

  if (lower.includes("route") || text.includes("రూట్")) {
    return { language, intent: "search_routes", routeQuery: from ?? text.trim(), from, to, isTanglish: tanglish };
  }

  if (busId) {
    return { language, intent: "bus_location", busId, isTanglish: tanglish };
  }

  return { language, intent: "unknown", from, to, isTanglish: tanglish };
}
