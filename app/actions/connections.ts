"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  acceptConnection as acceptConnectionRow,
  declineConnection as declineConnectionRow,
  requestConnection as requestConnectionRow,
  setViewerConnectionFlag,
} from "@/lib/db";
import { findGraphBranch, getPersonalGraph } from "@/lib/graph";
import { isProfileUserId } from "@/lib/profile-link";
import { getCurrentUser } from "@/lib/session";

export async function requestConnection(formData: FormData) {
  const otherId = String(formData.get("otherUserId") ?? "");
  const returnTo = safeReturnTo(formData.get("returnTo"), profilePath(otherId));
  const user = await getCurrentUser();
  if (!user) redirect(withError(returnTo, "signin"));
  if (!isProfileUserId(otherId)) redirect(withError(returnTo, "missing"));

  let result: Awaited<ReturnType<typeof requestConnectionRow>>;
  try {
    result = await requestConnectionRow(user.id, otherId);
  } catch {
    redirect(withError(returnTo, "save"));
  }

  if (result === "self") redirect(withError(returnTo, "self"));
  if (result === "missing-user") redirect(withError(returnTo, "missing"));
  finish(returnTo, otherId);
}

export async function acceptConnection(formData: FormData) {
  const otherId = String(formData.get("otherUserId") ?? "");
  const returnTo = safeReturnTo(formData.get("returnTo"), profilePath(otherId));
  const user = await getCurrentUser();
  if (!user) redirect(withError(returnTo, "signin"));
  if (!isProfileUserId(otherId)) redirect(withError(returnTo, "missing"));

  const chosen = String(formData.get("eventId") ?? "").trim();
  const eventId = chosen ? chosen : null;

  let result: Awaited<ReturnType<typeof acceptConnectionRow>>;
  try {
    result = await acceptConnectionRow(user.id, otherId, eventId);
  } catch {
    redirect(withError(returnTo, "save"));
  }

  if (result !== "ok") redirect(withError(returnTo, result === "missing" ? "missing" : result));
  finish(returnTo, otherId);
}

export async function realizeConnection(formData: FormData) {
  const otherId = String(formData.get("otherUserId") ?? "");
  const returnTo = safeReturnTo(formData.get("returnTo"), "/");
  const user = await getCurrentUser();
  if (!user) redirect(withError(returnTo, "signin"));
  if (!isProfileUserId(otherId)) redirect(withError(returnTo, "missing"));

  let result: "ok" | "missing" | "self" | "save" = "missing";
  try {
    const graph = await getPersonalGraph(user.id);
    const branch = graph ? findGraphBranch(graph, otherId) : null;
    if (branch && !branch.real && branch.degree >= 2) {
      const requested = await requestConnectionRow(user.id, otherId);
      if (requested === "pending" || requested === "reopened" || requested === "already-pending") {
        result = "ok";
      } else if (requested === "self") {
        result = "self";
      } else if (requested === "missing-user") {
        result = "missing";
      } else {
        result = "save";
      }
    }
  } catch {
    result = "save";
  }

  if (result !== "ok") redirect(withError(returnTo, result === "self" ? "self" : result));
  finish(returnTo, otherId);
}

export async function declineConnection(formData: FormData) {
  const otherId = String(formData.get("otherUserId") ?? "");
  const returnTo = safeReturnTo(formData.get("returnTo"), profilePath(otherId));
  const user = await getCurrentUser();
  if (!user) redirect(withError(returnTo, "signin"));
  if (!isProfileUserId(otherId)) redirect(withError(returnTo, "missing"));

  let result: Awaited<ReturnType<typeof declineConnectionRow>>;
  try {
    result = await declineConnectionRow(user.id, otherId);
  } catch {
    redirect(withError(returnTo, "save"));
  }

  if (result !== "ok") redirect(withError(returnTo, result === "missing" ? "missing" : result));
  finish(returnTo, otherId);
}

export async function updateConnectionSide(formData: FormData) {
  const otherId = String(formData.get("otherUserId") ?? "");
  const returnTo = safeReturnTo(formData.get("returnTo"), profilePath(otherId));
  const action = String(formData.get("visibilityAction") ?? "");
  const user = await getCurrentUser();
  if (!user) redirect(withError(returnTo, "signin"));
  if (!isProfileUserId(otherId)) redirect(withError(returnTo, "missing"));
  if (action !== "public" && action !== "close" && action !== "unclose") {
    redirect(withError(returnTo, "save"));
  }

  let result: Awaited<ReturnType<typeof setViewerConnectionFlag>>;
  try {
    result = await setViewerConnectionFlag(user.id, otherId, action);
  } catch {
    redirect(withError(returnTo, "save"));
  }

  if (result !== "ok") redirect(withError(returnTo, result === "missing" ? "missing" : "not-confirmed"));
  finish(returnTo, otherId);
}

function finish(returnTo: string, otherId: string) {
  revalidatePath("/");
  revalidatePath("/common-ground");
  if (isProfileUserId(otherId)) revalidatePath(`/u/${otherId}`);
  redirect(returnTo);
}

function profilePath(userId: string): string {
  return isProfileUserId(userId) ? `/u/${userId}` : "/";
}

function safeReturnTo(value: FormDataEntryValue | null, fallback: string): string {
  const raw = typeof value === "string" ? value : "";
  if (raw === "/") return "/";
  const match = /^\/u\/([a-z0-9_-]{1,80})$/.exec(raw);
  if (match && isProfileUserId(match[1])) return raw;
  return fallback;
}

function withError(path: string, code: string): string {
  return `${path}?connectError=${encodeURIComponent(code)}`;
}
