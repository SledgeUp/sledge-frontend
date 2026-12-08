/**
 * Picks the background photo for a market, parlay or live stage from its event text.
 * Photos are original AI-generated images (no crests, logos or real players) in /public/events.
 */
export type EventPhoto = "cricket" | "football" | "europe" | "watch";

const EUROPE = /champions league|\bUCL\b|europa league|conference league/i;
const CRICKET = /cricket|\bODIs?\b|\bT20Is?\b|\bIPL\b|wickets?\b|centur(?:y|ies)|innings|sri lanka|test match|\bBCCI\b|\bICC\b/i;
const FOOTBALL = /football|soccer|premier league|\bEPL\b|goals?\b|arsenal|chelsea|liverpool|manchester|man city|man united|tottenham|newcastle|madrid|barcelona|barça|leipzig|league table/i;

export function eventPhoto(text: string, category?: string | null, fallback: EventPhoto | null = null): EventPhoto | null {
  const c = (category ?? "").toLowerCase();
  if (EUROPE.test(text)) return "europe";
  if (c === "cricket" || CRICKET.test(text)) return "cricket";
  if (c === "football" || FOOTBALL.test(text)) return "football";
  return fallback;
}

/** Class names for an element that shows the event photo (see `.photo-*` in product.css). */
export const photoClass = (photo: EventPhoto | null) => (photo ? ` photo-${photo}` : "");
