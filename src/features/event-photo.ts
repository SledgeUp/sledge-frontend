/**
 * Picks the background photo for a market, parlay or live stage from its event text.
 * The same photo set is used in Explore, groups and public share pages.
 */
export type EventPhoto = "cricket" | "football" | "europe" | "watch";

const EUROPE = /champions league|\bUCL\b|europa league|conference league/i;
const CRICKET =
  /cricket|\bODIs?\b|\bT20Is?\b|\bIPL\b|wickets?\b|centur(?:y|ies)|innings|sri lanka|test match|\bBCCI\b|\bICC\b/i;
const FOOTBALL =
  /football|soccer|premier league|\bEPL\b|goals?\b|arsenal|chelsea|liverpool|manchester|man city|man united|tottenham|newcastle|madrid|barcelona|barça|leipzig|league table/i;

export function eventPhoto(
  text: string,
  category?: string | null,
  fallback: EventPhoto | null = null,
): EventPhoto | null {
  const c = (category ?? "").toLowerCase();
  if (EUROPE.test(text)) return "europe";
  if (c === "cricket" || CRICKET.test(text)) return "cricket";
  if (c === "football" || FOOTBALL.test(text)) return "football";
  return fallback;
}

/** Class names for an element that shows the event photo (see `.photo-*` in product.css). */
export const photoClass = (photo: EventPhoto | null) =>
  photo ? ` photo-${photo}` : "";

export function scene(question: string, category?: string | null) {
  const text = (category ?? "") + " " + question;
  if (/music|band|album|live set|song|concert|encore/i.test(text)) return "gig";
  if (/gaming|esport|console|steam|fortnite|valorant/i.test(text))
    return "gaming";
  if (/NBA|basketball|lakers|warriors/i.test(text)) return "ball";
  if (/tech|software|chip|iPhone|apple|bitcoin|crypto/i.test(text))
    return "tech";
  const sport = eventPhoto(question, category);
  if (sport === "cricket") return "cricket";
  if (sport === "europe") return "crowd";
  if (sport === "football")
    return /arsenal|liverpool/i.test(text) ? "crowd" : "field";
  return "mic";
}
