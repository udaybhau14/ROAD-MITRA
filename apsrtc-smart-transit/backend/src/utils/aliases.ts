/**
 * APSRTC place aliases — preserves the user's existing aliases from api (1).py
 * and extends them with Telugu script -> English canonical mappings for voice queries.
 */
export const PLACE_ALIASES: Record<string, string> = {
  // English / colloquial aliases (from api (1).py)
  VIZAG: "VISAKHAPATNAM",
  BEZAWADA: "VIJAYAWADA",
  BZA: "VIJAYAWADA",
  VJA: "VIJAYAWADA",
  TIRUPATI: "TIRUPATHI",
  RAJAHMUNDRY: "RAJAMAHENDRAVARAM",
  CUDDAPAH: "KADAPA",
  ANANTHAPUR: "ANANTAPUR",
  ANANTAPURAMU: "ANANTAPUR",
  BENGALURU: "BANGALORE",
  HYD: "HYDERABAD",
  SECUNDERABAD: "HYDERABAD",
  NELLORE: "NELLORE",
  GNT: "GUNTUR",
  KDP: "KADAPA",
  KNL: "KURNOOL",
  KKD: "KAKINADA",
  ONG: "ONGOLE",
  TPT: "TIRUPATI",
  MNGL: "MANGALAGIRI",
  ELR: "ELURU",
  MTM: "MACHILIPATNAM",
  VZM: "VIZIANAGARAM",
  SKLM: "SRIKAKULAM",
};

/**
 * Telugu script city/station names mapped to canonical English names.
 */
export const TELUGU_PLACE_MAP: Record<string, string> = {
  "విజయవాడ": "Vijayawada",
  "గుంటూరు": "Guntur",
  "మంగళగిరి": "Mangalagiri",
  "విశాఖపట్నం": "Visakhapatnam",
  "వైజాగ్": "Visakhapatnam",
  "తిరుపతి": "Tirupati",
  "నెల్లూరు": "Nellore",
  "హైదరాబాద్": "Hyderabad",
  "కర్నూలు": "Kurnool",
  "కడప": "Kadapa",
  "అనంతపురం": "Anantapur",
  "రాజమండ్రి": "Rajahmundry",
  "రాజమహేంద్రవరం": "Rajamahendravaram",
  "కాకినాడ": "Kakinada",
  "ఒంగోలు": "Ongole",
  "ఏలూరు": "Eluru",
  "మచిలీపట్నం": "Machilipatnam",
  "తెనాలి": "Tenali",
  "చిత్తూరు": "Chittoor",
  "శ్రీకాకుళం": "Srikakulam",
  "విజయనగరం": "Vizianagaram",
  "నరసరావుపేట": "Narasaraopet",
  "భీమవరం": "Bhimavaram",
  "తాడేపల్లిగూడెం": "Tadepalligudem",
  "నంద్యాల": "Nandyal",
  "హిందూపూర్": "Hindupur",
  "ప్రొద్దుటూరు": "Proddatur",
  "గుడివాడ": "Gudivada",
  "అమరావతి": "Amaravati",
  "బెంగళూరు": "Bangalore",
  "చెన్నై": "Chennai",
};

export function normalizePlaceName(input: string): string {
  const trimmed = input.trim();
  // Direct Telugu replacement if any
  for (const [te, en] of Object.entries(TELUGU_PLACE_MAP)) {
    if (trimmed === te) {
      return en.toUpperCase();
    }
  }
  const upper = trimmed
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return PLACE_ALIASES[upper] ?? upper;
}

/**
 * Simple Levenshtein similarity score (0..1) for fuzzy speech-to-text station matching.
 */
export function stringSimilarity(a: string, b: string): number {
  const s1 = a.toUpperCase().trim();
  const s2 = b.toUpperCase().trim();
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;
  if (s1.length < 2 || s2.length < 2) return 0;

  const prev = new Array<number>(s2.length + 1);
  const curr = new Array<number>(s2.length + 1);
  for (let j = 0; j <= s2.length; j++) prev[j] = j;

  for (let i = 1; i <= s1.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= s2.length; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= s2.length; j++) prev[j] = curr[j];
  }
  const maxLen = Math.max(s1.length, s2.length);
  return 1 - prev[s2.length] / maxLen;
}
