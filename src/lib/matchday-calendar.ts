import type { Matchday } from "./matchday";

const stamp = (date: string | Date) =>
  new Date(date)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
const escapeText = (value: string) =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/[;,]/g, "\\$&");

function fold(line: string) {
  const encoder = new TextEncoder();
  let size = 0;
  let result = "";
  for (const char of line) {
    const length = encoder.encode(char).length;
    if (size + length > 75) {
      result += "\r\n ";
      size = 1;
    }
    result += char;
    size += length;
  }
  return result;
}

export function matchdayCalendar(day: Matchday, url: string, now = new Date()) {
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Sledge//Matchdays//EN",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      "UID:" + day.roomId + "@sledgeup.vercel.app",
      "SEQUENCE:" + day.version,
      "DTSTAMP:" + stamp(now),
      "DTSTART:" + stamp(day.startsAt),
      "SUMMARY:" + escapeText(day.name),
      "DESCRIPTION:" +
        escapeText([day.description, url].filter(Boolean).join("\n\n")),
      "URL:" + url,
      "END:VEVENT",
      "END:VCALENDAR",
    ]
      .map(fold)
      .join("\r\n") + "\r\n"
  );
}
