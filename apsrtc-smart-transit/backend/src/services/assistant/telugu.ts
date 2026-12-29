import { DataFreshness } from "../../types/transit.js";
import { TELUGU_PLACE_MAP } from "../../utils/aliases.js";

/**
 * Reverse lookup: Canonical English city/station name -> Telugu script.
 */
const EN_TO_TE_PLACE: Record<string, string> = {};
for (const [te, en] of Object.entries(TELUGU_PLACE_MAP)) {
  const key = en.toUpperCase();
  if (!EN_TO_TE_PLACE[key]) {
    EN_TO_TE_PLACE[key] = te;
  }
}

// Add extra common AP corridor towns & stops for natural Telugu pronunciation
Object.assign(EN_TO_TE_PLACE, {
  TADEPALLE: "తాడేపల్లి",
  TADEPALLI: "తాడేపల్లి",
  KAZE: "కాజా",
  KAZA: "కాజా",
  NUMBUR: "నంబూరు",
  NUMBURU: "నంబూరు",
  CHILAKALURIPET: "చిలకలూరిపేట",
  MARTUR: "మార్టూరు",
  ADDANKI: "అద్దంకి",
  KAVALI: "కావలి",
  NAIDUPETA: "నాయుడుపేట",
  SULLURPETA: "సూళ్లూరుపేట",
  GUDUR: "గూడూరు",
  SURYAPET: "సూర్యాపేట",
  NARKETPALLY: "నార్కట్‌పల్లి",
  KODAD: "కోదాడ",
  NANDIGAMA: "నందిగామ",
  JAGGAYYAPET: "జగ్గయ్యపేట",
  TUNI: "తుని",
  ANAKAPALLE: "అనకాపల్లి",
  HANUMANJUNCTION: "హనుమాన్ జంక్షన్",
  "HANUMAN JUNCTION": "హనుమాన్ జంక్షన్",
  "AUTONAGAR BUS STATION": "ఆటోనగర్ బస్ స్టేషన్",
  "SRISAILAM": "శ్రీశైలం",
  "MARKAPURAM": "మార్కాపురం",
  "VINUKONDA": "వినుకొండ",
  "MACHARLA": "మాచర్ల",
  "PIDUGURALLA": "పిడుగురాళ్ల",
  "SATTENAPALLE": "సత్తెనపల్లి",
  "REPALLE": "రేపల్లె",
  "BAPATLA": "బాపట్ల",
  "CHIRALA": "చీరాల",
  "TANUKU": "తణుకు",
  "PALAKOLLU": "పాలకొల్లు",
  "RAVULAPALEM": "రావులపాలెం",
  "JANGAREDDYGUDEM": "జంగారెడ్డిగూడెం",
  "NUZVID": "నూజివీడు",
  "TIRUVURU": "తిరువూరు",
  "DHARMAVARAM": "ధర్మవరం",
  "GUNTAKAL": "గుంతకల్లు",
  "ADONI": "ఆదోని",
  "MADANAPALLE": "మదనపల్లె",
  "SRI KALAHASTI": "శ్రీకాళహస్తి",
  "SRIKALAHASTI": "శ్రీకాళహస్తి",
  "PUTTAPARTHI": "పుట్టపర్తి",
  "POTHARAM": "పోతారం",
  "KANIGIRI": "కనిగిరి",
  "KANDUKUR": "కందుకూరు",
  "ATMAKUR": "ఆత్మకూరు",
  "ALLAGADDA": "ఆళ్లగడ్డ",
  "KODUR": "కోడూరు",
  "RAJAMPET": "రాజంపేట",
  "RAYACHOTI": "రాయచోటి",
  "PALMANER": "పలమనేరు",
  "TIRUPATHI": "తిరుపతి",
  "KANAKADURGA WARADHI": "కనకదుర్గ వారధి",
  "KANCHANAPALLI": "కుంచనపల్లి",
  "KUNCHANAPALLI": "కుంచనపల్లి",
  "KAZA TOLL PLAZA": "కాజా టోల్ ప్లాజా",
  "TADEPALLI X ROAD": "తాడేపల్లి క్రాస్ రోడ్",
  "PEDAKAKANI": "పెదకాకాని",
  "NAMBURU": "నంబూరు",
  "NAMBUR": "నంబూరు",
  "MANGALAGIRI": "మంగళగిరి",
  "FIRE STATION BUS STOP": "ఫైర్ స్టేషన్",
  "FIRE STATION": "ఫైర్ స్టేషన్",
  "BENZ CIRCLE": "బెంజ్ సర్కిల్",
  "VARADHI": "వారధి",
});

/**
 * Strips verbose landmark suffixes from raw GTFS stop names so voice playback sounds natural.
 * e.g. "Tadepalli X Road Opp Dvr Complex-Cromo Enterprise" -> "Tadepalli X Road"
 */
export function cleanStopLabel(raw: string): string {
  return raw
    .replace(/\s*-?\s*(?:opp\.?|opposite|near|beside|behind|adjacent|above|below)\b.*$/i, "")
    .replace(/\s*-\s*(?:vja|vzg|gnt|hyd|tpt)\b.*$/i, "")
    .replace(/\s+/g, " ")
    .trim() || raw.trim();
}

const CATEGORY_TO_TE: Record<string, string> = {
  "GARUDA PLUS": "గరుడ ప్లస్ ఏసీ",
  GARUDA: "గరుడ ఏసీ",
  AMARAVATHI: "అమరావతి ఏసీ",
  "INDRA AC": "ఇంద్ర ఏసీ",
  "SUPER LUXURY": "సూపర్ లగ్జరీ",
  "ULTRA DELUXE": "అల్ట్రా డీలక్స్",
  "SAPTHAGIRI EXPRESS": "సప్తగిరి ఎక్స్‌ప్రెస్",
  EXPRESS: "ఎక్స్‌ప్రెస్",
  "METRO EXPRESS": "మెట్రో ఎక్స్‌ప్రెస్",
  "PALLE VELUGU": "పల్లె వెలుగు",
  "CITY SERVICE": "సిటీ బస్సు",
  "APSRTC BUS": "ఆర్టీసీ బస్సు",
};

const FRESHNESS_TO_TE: Record<DataFreshness, string> = {
  LIVE: "లైవ్ GPS",
  ESTIMATED: "అంచనా సమయం",
  SCHEDULED: "షెడ్యూల్డ్ సమయం",
  STALE: "చివరిగా నమోదైన GPS",
  UNAVAILABLE: "ప్రస్తుతం అందుబాటులో లేదు",
};

const STATUS_TO_TE: Record<string, string> = {
  ON_TIME: "సమయానికి ఉంది",
  DELAYED: "ఆలస్యంగా నడుస్తోంది",
  CANCELLED: "రద్దు చేయబడింది",
  SCHEDULED: "షెడ్యూల్డ్",
};

export function toTeluguPlace(name: string): string {
  const cleaned = cleanStopLabel(name);
  const upper = cleaned.toUpperCase();
  if (EN_TO_TE_PLACE[upper]) return EN_TO_TE_PLACE[upper];

  // Try matching known prefix town/landmark inside longer names
  for (const [enKey, teVal] of Object.entries(EN_TO_TE_PLACE)) {
    if (enKey.length >= 4 && upper.startsWith(enKey + " ")) {
      if (upper.includes("BUS STATION") || upper.includes("BUS STAND") || upper.endsWith(" BS")) {
        return `${teVal} బస్ స్టేషన్`;
      }
      if (upper.includes("TOLL PLAZA")) return `${teVal} టోల్ ప్లాజా`;
      if (upper.includes("CROSS ROAD") || upper.includes("X ROAD")) return `${teVal} క్రాస్ రోడ్`;
      if (upper.includes("BYPASS")) return `${teVal} బైపాస్`;
      return teVal;
    }
  }

  // Try matching trailing "Bus Station" / prefix town
  const stripped = upper.replace(/\b(BUS STATION|BUS STAND|BS|DEPOT|BYPASS|CROSS ROAD|X ROAD|JUNCTION)\b/g, "").trim();
  if (EN_TO_TE_PLACE[stripped]) {
    if (upper.includes("BUS STATION") || upper.includes("BUS STAND") || upper.endsWith(" BS")) {
      return `${EN_TO_TE_PLACE[stripped]} బస్ స్టేషన్`;
    }
    if (upper.includes("BYPASS")) {
      return `${EN_TO_TE_PLACE[stripped]} బైపాస్`;
    }
    return EN_TO_TE_PLACE[stripped];
  }
  return cleaned;
}

export function toTeluguCategory(category: string): string {
  return CATEGORY_TO_TE[category.trim().toUpperCase()] ?? category;
}

export function toTeluguFreshness(freshness: DataFreshness): string {
  return FRESHNESS_TO_TE[freshness] ?? freshness;
}

export function toTeluguStatus(status: string): string {
  return STATUS_TO_TE[status.toUpperCase()] ?? status;
}

/**
 * Formats seconds since midnight (or 12h string like "2:45 AM") into natural spoken Telugu.
 * Example: 2:45 AM -> "తెల్లవారుజామున 2:45 గంటలకు", 8:30 AM -> "ఉదయం 8:30 గంటలకు", 6:15 PM -> "సాయంత్రం 6:15 గంటలకు"
 */
export function toTeluguTime(input: string | number): string {
  let hour24 = 0;
  let minute = 0;
  let dayOffset = 0;

  if (typeof input === "number") {
    const safe = Math.max(0, Math.round(input));
    dayOffset = Math.floor(safe / 86400);
    const secInDay = safe % 86400;
    hour24 = Math.floor(secInDay / 3600);
    minute = Math.floor((secInDay % 3600) / 60);
  } else {
    const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)(?:\s*\(\+(\d+)d\))?$/i.exec(input.trim());
    if (!m) return input;
    const h12 = Number(m[1]);
    minute = Number(m[2]);
    const period = m[3].toUpperCase();
    dayOffset = m[4] ? Number(m[4]) : 0;
    hour24 = period === "PM" ? (h12 % 12) + 12 : h12 % 12;
  }

  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const minStr = String(minute).padStart(2, "0");

  let partOfDay = "ఉదయం";
  if (hour24 >= 0 && hour24 < 5) partOfDay = "తెల్లవారుజామున";
  else if (hour24 >= 5 && hour24 < 12) partOfDay = "ఉదయం";
  else if (hour24 >= 12 && hour24 < 16) partOfDay = "మధ్యాహ్నం";
  else if (hour24 >= 16 && hour24 < 19) partOfDay = "సాయంత్రం";
  else partOfDay = "రాత్రి";

  const dayLabel = dayOffset > 0 ? "మరుసటి రోజు " : "";
  return `${dayLabel}${partOfDay} ${h12}:${minStr} గంటలకు`;
}

export function toTeluguDuration(minutes: number): string {
  const safe = Math.max(1, Math.round(minutes));
  if (safe < 60) return `${safe} నిమిషాలు`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  const hLabel = h === 1 ? "1 గంట" : `${h} గంటల`;
  if (m === 0) return h === 1 ? "1 గంట" : `${h} గంటలు`;
  return `${hLabel} ${m} నిమిషాలు`;
}

export function formatMainStopsTe(stops: string[]): string {
  return stops.map((s) => toTeluguPlace(s)).join(", ");
}
