import { canonicalLumaUrl, isLumaHost } from "./luma-url";
import type { ParsedEvent } from "./parsed-event";

export type LumaError = "luma-url" | "luma-fetch" | "luma-parse" | "luma-fields";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const MAX_PAGE_BYTES = 2_000_000;

export async function readLumaEvent(
  input: string,
): Promise<{ ok: true; event: ParsedEvent } | { ok: false; error: LumaError }> {
  const pageUrl = canonicalLumaUrl(input);
  if (!pageUrl) return { ok: false, error: "luma-url" };

  const html = await fetchLumaHtml(pageUrl);
  if (html === null) return { ok: false, error: "luma-fetch" };

  const parsed = parseLumaHtml(html, pageUrl);
  if (!parsed.ok) return parsed;
  return { ok: true, event: { ...parsed.event, source: "luma_url" } };
}

export function parseLumaHtml(
  html: string,
  pageUrl: string,
): { ok: true; event: ParsedEvent } | { ok: false; error: "luma-parse" | "luma-fields" } {
  const events = readEventNodes(html);
  if (events.length !== 1) return { ok: false, error: "luma-parse" };

  const event = events[0];
  const name = textValue(event.name);
  const startsAt = textValue(event.startDate);
  const endsAt = textValue(event.endDate);
  const location = locationLabel(event.location);
  const urlValue = textValue(event.url) ?? textValue(event["@id"]);
  const absoluteUrl = urlValue ? absoluteHttpUrl(urlValue, pageUrl) : null;
  const startsIso = startsAt ? toUtcIso(startsAt) : null;
  const endsIso = endsAt ? toUtcIso(endsAt) : null;

  if (!name || !startsIso || !endsIso || !location || !absoluteUrl) {
    return { ok: false, error: "luma-fields" };
  }

  return {
    ok: true,
    event: {
      source: "luma_url",
      name: clip(name, 300),
      starts_at: startsIso,
      ends_at: endsIso,
      location: clip(location, 500),
      luma_url: absoluteUrl,
    },
  };
}

async function fetchLumaHtml(pageUrl: string): Promise<string | null> {
  try {
    const response = await fetch(pageUrl, {
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "User-Agent": USER_AGENT,
      },
    });
    if (!response.ok) return null;
    const finalHost = new URL(response.url).hostname;
    if (!isLumaHost(finalHost)) return null;
    return await readLimitedText(response, MAX_PAGE_BYTES);
  } catch {
    return null;
  }
}

async function readLimitedText(response: Response, maxBytes: number): Promise<string | null> {
  const reader = response.body?.getReader();
  if (!reader) {
    const text = await response.text();
    return text.length > maxBytes ? null : text;
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

function readEventNodes(html: string): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  const scripts = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(scripts)) {
    const attrs = match[1] ?? "";
    if (!/type\s*=\s*["']application\/ld\+json["']/i.test(attrs)) continue;
    const parsed = parseJsonLd(match[2] ?? "");
    if (parsed !== undefined) collectEvents(parsed, found);
  }
  return uniqueEvents(found);
}

function parseJsonLd(raw: string): unknown {
  const text = raw.trim();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    try {
      return JSON.parse(decodeHtml(text)) as unknown;
    } catch {
      return undefined;
    }
  }
}

function collectEvents(value: unknown, into: Record<string, unknown>[]): void {
  if (Array.isArray(value)) {
    for (const item of value) collectEvents(item, into);
    return;
  }
  if (!value || typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  if (isEventType(record["@type"])) into.push(record);
  if ("@graph" in record) collectEvents(record["@graph"], into);
}

function uniqueEvents(events: Record<string, unknown>[]): Record<string, unknown>[] {
  const unique = new Map<string, Record<string, unknown>>();
  for (const event of events) {
    const key =
      textValue(event["@id"]) ??
      textValue(event.url) ??
      `${textValue(event.name) ?? ""}|${textValue(event.startDate) ?? ""}`;
    if (!unique.has(key)) unique.set(key, event);
  }
  return [...unique.values()];
}

function isEventType(type: unknown): boolean {
  const types = Array.isArray(type) ? type : [type];
  return types.some((item) => {
    if (typeof item !== "string") return false;
    const name = item.split("/").pop() ?? item;
    return name === "Event" || (name.endsWith("Event") && !name.endsWith("Series"));
  });
}

function locationLabel(location: unknown): string | null {
  if (typeof location === "string") return nonempty(location);
  if (Array.isArray(location)) {
    const parts = location
      .map((item) => locationLabel(item))
      .filter((item): item is string => Boolean(item));
    return parts.length ? parts.join("; ") : null;
  }
  if (!location || typeof location !== "object") return null;

  const record = location as Record<string, unknown>;
  const name = textValue(record.name) ?? "";
  const address = addressLabel(record.address);
  if (name && address) {
    const rest = address
      .split(", ")
      .filter((part) => part.toLowerCase() !== name.toLowerCase());
    return rest.length ? `${name}, ${rest.join(", ")}` : name;
  }
  return name || address || null;
}

function addressLabel(address: unknown): string | null {
  if (typeof address === "string") return nonempty(address);
  if (!address || typeof address !== "object") return null;
  const record = address as Record<string, unknown>;
  const parts = [
    record.streetAddress,
    record.addressLocality,
    record.addressRegion,
    record.postalCode,
    record.addressCountry,
  ]
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean);

  const unique: string[] = [];
  for (const part of parts) {
    if (!unique.some((existing) => existing.toLowerCase() === part.toLowerCase())) {
      unique.push(part);
    }
  }
  return unique.length ? unique.join(", ") : null;
}

function absoluteHttpUrl(value: string, base: string): string | null {
  try {
    const url = new URL(value, base);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function toUtcIso(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function textValue(value: unknown): string | null {
  return typeof value === "string" ? nonempty(value) : null;
}

function nonempty(value: string): string | null {
  const trimmed = value.trim();
  return trimmed || null;
}

function decodeHtml(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, digits: string) => String.fromCharCode(Number(digits)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function clip(value: string, max: number): string {
  return value.length > max ? value.slice(0, max).trim() : value;
}
