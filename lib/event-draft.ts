import "server-only";

import { cookies } from "next/headers";
import type { ParsedEvent } from "./parsed-event";

const DRAFT_COOKIE = "linkup_event_draft";
const THIRTY_MINUTES = 60 * 30;

export async function readEventDraft(): Promise<ParsedEvent | null> {
  const jar = await cookies();
  const raw = jar.get(DRAFT_COOKIE)?.value;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as unknown;
    return isParsedEvent(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function writeEventDraft(event: ParsedEvent): Promise<void> {
  const jar = await cookies();
  jar.set(DRAFT_COOKIE, encodeURIComponent(JSON.stringify(event)), cookieOptions(THIRTY_MINUTES));
}

export async function clearEventDraft(): Promise<void> {
  const jar = await cookies();
  jar.set(DRAFT_COOKIE, "", cookieOptions(0));
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge,
  };
}

function isParsedEvent(value: unknown): value is ParsedEvent {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (record.source !== "ics" && record.source !== "luma_url") return false;
  if (typeof record.name !== "string" || !record.name.trim() || record.name.length > 300) {
    return false;
  }
  if (!isIso(record.starts_at)) return false;
  if (record.ends_at !== null && !isIso(record.ends_at)) return false;
  if (
    record.location !== null &&
    (typeof record.location !== "string" || record.location.length > 500)
  ) {
    return false;
  }
  if (
    record.luma_url !== null &&
    (typeof record.luma_url !== "string" || record.luma_url.length > 2000)
  ) {
    return false;
  }
  if (record.source === "luma_url") {
    return record.ends_at !== null && typeof record.location === "string" && record.location.length > 0 && typeof record.luma_url === "string";
  }
  return true;
}

function isIso(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}
