import { isHttpUrl } from "./luma-url";
import type { ParsedEvent } from "./parsed-event";

export type IcsError = "ics-parse" | "ics-many" | "ics-fields";

export function parseIcs(
  text: string,
): { ok: true; event: ParsedEvent } | { ok: false; error: IcsError } {
  const lines = unfold(text.replace(/^\uFEFF/, ""));
  const eventCount = lines.filter((line) => line === "BEGIN:VEVENT").length;
  if (eventCount === 0) return { ok: false, error: "ics-parse" };
  if (eventCount > 1) return { ok: false, error: "ics-many" };

  const properties = readEventProperties(lines);
  if (!properties) return { ok: false, error: "ics-parse" };

  const name = cleanText(properties.summary ?? "");
  const startsAt = properties.dtstart ? parseIcsDate(properties.dtstart) : null;
  if (!name || !startsAt) return { ok: false, error: "ics-fields" };

  const endsAt = properties.dtend ? parseIcsDate(properties.dtend) : null;
  const location = properties.location ? cleanLocation(properties.location) : null;
  const lumaUrl = readEventUrl(properties);

  return {
    ok: true,
    event: {
      source: "ics",
      name: clip(name, 300),
      starts_at: startsAt,
      ends_at: endsAt,
      location: location ? clip(location, 500) : null,
      luma_url: lumaUrl,
    },
  };
}

type DatedProperty = {
  value: string;
  tzid?: string;
  dateOnly: boolean;
};

type EventProperties = {
  summary?: string;
  location?: string;
  url?: string;
  description?: string;
  dtstart?: DatedProperty;
  dtend?: DatedProperty;
};

function unfold(text: string): string[] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines: string[] = [];
  for (const line of normalized.split("\n")) {
    if ((line.startsWith(" ") || line.startsWith("\t")) && lines.length > 0) {
      lines[lines.length - 1] += line.slice(1);
    } else if (line.length > 0) {
      lines.push(line);
    }
  }
  return lines;
}

function readEventProperties(lines: string[]): EventProperties | null {
  let depth = 0;
  let capturing = false;
  let eventDepth = -1;
  const properties: EventProperties = {};

  for (const line of lines) {
    if (line.startsWith("BEGIN:")) {
      if (line === "BEGIN:VEVENT" && !capturing) {
        capturing = true;
        eventDepth = depth;
      }
      depth += 1;
      continue;
    }
    if (line.startsWith("END:")) {
      depth -= 1;
      if (capturing && depth === eventDepth) return properties;
      continue;
    }
    if (!capturing || depth !== eventDepth + 1) continue;

    const property = splitProperty(line);
    if (!property) continue;
    if (property.name === "SUMMARY" && properties.summary === undefined) {
      properties.summary = property.value;
    } else if (property.name === "LOCATION" && properties.location === undefined) {
      properties.location = property.value;
    } else if (property.name === "URL" && properties.url === undefined) {
      properties.url = property.value;
    } else if (property.name === "DESCRIPTION" && properties.description === undefined) {
      properties.description = property.value;
    } else if (property.name === "DTSTART" && !properties.dtstart) {
      properties.dtstart = datedProperty(property);
    } else if (property.name === "DTEND" && !properties.dtend) {
      properties.dtend = datedProperty(property);
    }
  }

  return null;
}

function datedProperty(property: { value: string; params: Record<string, string> }): DatedProperty {
  return {
    value: property.value.trim(),
    tzid: property.params.tzid,
    dateOnly: (property.params.value ?? "").toUpperCase() === "DATE",
  };
}

function splitProperty(
  line: string,
): { name: string; params: Record<string, string>; value: string } | null {
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') quoted = !quoted;
    if (character === ":" && !quoted) {
      const left = line.slice(0, index);
      const parts = splitSemicolons(left);
      const name = parts[0]?.toUpperCase();
      if (!name) return null;
      const params: Record<string, string> = {};
      for (const part of parts.slice(1)) {
        const eq = part.indexOf("=");
        if (eq === -1) continue;
        const key = part.slice(0, eq).trim().toLowerCase();
        let value = part.slice(eq + 1).trim();
        if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
          value = value.slice(1, -1);
        }
        params[key] = value;
      }
      return { name, params, value: line.slice(index + 1) };
    }
  }
  return null;
}

function splitSemicolons(input: string): string[] {
  const parts: string[] = [];
  let current = "";
  let quoted = false;
  for (const character of input) {
    if (character === '"') quoted = !quoted;
    if (character === ";" && !quoted) {
      parts.push(current);
      current = "";
    } else {
      current += character;
    }
  }
  parts.push(current);
  return parts;
}

function readEventUrl(properties: EventProperties): string | null {
  const declared = properties.url ? usableUrl(unescapeText(properties.url).trim()) : null;
  if (declared) return declared;

  const description = properties.description ? unescapeText(properties.description) : "";
  const match = description.match(/https?:\/\/[^\s<>"']+/i);
  if (!match) return null;
  return usableUrl(match[0].replace(/[.,)]+$/, ""));
}

function usableUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || !isHttpUrl(trimmed)) return null;
  return trimmed;
}

function parseIcsDate(property: DatedProperty): string | null {
  if (property.dateOnly || /^\d{8}$/.test(property.value)) {
    const match = /^(\d{4})(\d{2})(\d{2})$/.exec(property.value);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (!isValidDate(year, month, day, 0, 0, 0)) return null;
    return new Date(Date.UTC(year, month - 1, day)).toISOString();
  }

  const match =
    /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z|([+-])(\d{2}):?(\d{2}))?$/.exec(
      property.value,
    );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (!isValidDate(year, month, day, hour, minute, second)) return null;

  if (match[7] && match[7] !== "Z") {
    const sign = match[8] === "-" ? -1 : 1;
    const offsetMinutes = sign * (Number(match[9]) * 60 + Number(match[10]));
    const utc = Date.UTC(year, month - 1, day, hour, minute, second) - offsetMinutes * 60_000;
    return new Date(utc).toISOString();
  }

  if (!match[7] && property.tzid) {
    return zonedToUtc(year, month, day, hour, minute, second, property.tzid);
  }

  return new Date(Date.UTC(year, month - 1, day, hour, minute, second)).toISOString();
}

function isValidDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  if (hour > 23 || minute > 59 || second > 59) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
}

function zonedToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string,
): string | null {
  try {
    const wallTime = Date.UTC(year, month - 1, day, hour, minute, second);
    let guess = wallTime;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const offset = zoneOffsetMs(new Date(guess), timeZone);
      if (offset === null) return null;
      const next = wallTime - offset;
      if (next === guess) break;
      guess = next;
    }
    return new Date(guess).toISOString();
  } catch {
    return null;
  }
}

function zoneOffsetMs(instant: Date, timeZone: string): number | null {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value;
  const year = read("year");
  const month = read("month");
  const day = read("day");
  const hour = read("hour");
  const minute = read("minute");
  const second = read("second");
  if (!year || !month || !day || hour === undefined || !minute || !second) return null;
  const normalizedHour = hour === "24" ? 0 : Number(hour);
  const zoned = Date.UTC(Number(year), Number(month) - 1, Number(day), normalizedHour, Number(minute), Number(second));
  return zoned - instant.getTime();
}

function unescapeText(value: string): string {
  let result = "";
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] === "\\" && index + 1 < value.length) {
      const next = value[index + 1];
      if (next === "n" || next === "N") result += "\n";
      else if (next === "\\" || next === "," || next === ";") result += next;
      else result += next;
      index += 1;
    } else {
      result += value[index];
    }
  }
  return result;
}

function cleanText(value: string): string {
  return unescapeText(value).replace(/\s+/g, " ").trim();
}

function cleanLocation(value: string): string | null {
  const text = unescapeText(value)
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join(", ");
  return text || null;
}

function clip(value: string, max: number): string {
  return value.length > max ? value.slice(0, max).trim() : value;
}
