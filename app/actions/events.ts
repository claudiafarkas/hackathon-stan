"use server";

import { redirect } from "next/navigation";
import { logParticipation, updateParticipantEvent } from "@/lib/db";
import { fromUtcDatetimeLocal } from "@/lib/format";
import { clearEventDraft, readEventDraft, writeEventDraft } from "@/lib/event-draft";
import { parseIcs } from "@/lib/ics";
import { readLumaEvent } from "@/lib/luma";
import { isHttpUrl } from "@/lib/luma-url";
import type { ParsedEvent } from "@/lib/parsed-event";
import { getCurrentUser } from "@/lib/session";

const MAX_ICS_BYTES = 200_000;

export async function previewIcs(formData: FormData) {
  const file = formData.get("ics");
  if (!(file instanceof File) || file.size === 0) {
    await clearEventDraft();
    redirect("/events/new?error=ics-empty");
  }
  if (file.size > MAX_ICS_BYTES) {
    await clearEventDraft();
    redirect("/events/new?error=ics-large");
  }

  const parsed = parseIcs(await file.text());
  if (!parsed.ok) {
    await clearEventDraft();
    redirect(`/events/new?error=${parsed.error}`);
  }

  await writeEventDraft(parsed.event);
  redirect("/events/new");
}

export async function previewLumaUrl(formData: FormData) {
  const parsed = await readLumaEvent(String(formData.get("lumaUrl") ?? ""));
  if (!parsed.ok) {
    await clearEventDraft();
    redirect(`/events/new?error=${parsed.error}`);
  }

  await writeEventDraft(parsed.event);
  redirect("/events/new");
}

export async function logImportedEvent(formData: FormData) {
  const status = formData.get("status");
  if (status !== "accepted" && status !== "declined") {
    redirect("/events/new?error=draft");
  }

  const user = await getCurrentUser();
  if (!user) redirect("/events/new?error=signin");

  const draft = await readEventDraft();
  if (!draft || !draftCanBeSaved(draft)) {
    await clearEventDraft();
    redirect("/events/new?error=draft");
  }

  let saved = false;
  try {
    await logParticipation(user.id, draft, status);
    saved = true;
  } catch {
    saved = false;
  }
  if (!saved) redirect("/events/new?error=save");

  await clearEventDraft();
  redirect("/");
}

export async function discardEventDraft() {
  await clearEventDraft();
  redirect("/events/new");
}

export async function updateSavedEvent(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  if (!/^event_[a-z0-9_]+$/.test(eventId)) redirect("/");
  const back = `/events/${eventId}/edit`;

  const user = await getCurrentUser();
  if (!user) redirect(`${back}?error=signin`);

  const name = String(formData.get("name") ?? "").replace(/\s+/g, " ").trim();
  const startsAt = fromUtcDatetimeLocal(String(formData.get("startsAt") ?? ""));
  const endRaw = String(formData.get("endsAt") ?? "").trim();
  const endsAt = endRaw ? fromUtcDatetimeLocal(endRaw) : null;
  const location = String(formData.get("location") ?? "").trim();
  const lumaUrl = String(formData.get("lumaUrl") ?? "").trim();

  if (!name || name.length > 300 || !startsAt || (endRaw && !endsAt)) {
    redirect(`${back}?error=fields`);
  }
  if (endsAt && endsAt < startsAt) redirect(`${back}?error=order`);
  if (location.length > 500) redirect(`${back}?error=fields`);
  if (lumaUrl && (lumaUrl.length > 2000 || !isHttpUrl(lumaUrl))) {
    redirect(`${back}?error=url`);
  }

  const result = await updateParticipantEvent(user.id, eventId, {
    name,
    starts_at: startsAt,
    ends_at: endsAt,
    location: location || null,
    luma_url: lumaUrl || null,
  });

  if (result === "missing") redirect(`${back}?error=missing`);
  if (result === "duplicate") redirect(`${back}?error=duplicate`);
  redirect("/");
}

function draftCanBeSaved(draft: ParsedEvent): boolean {
  if (draft.luma_url && !isHttpUrl(draft.luma_url)) return false;
  if (draft.source === "luma_url") {
    return Boolean(draft.ends_at && draft.location && draft.luma_url);
  }
  return true;
}
