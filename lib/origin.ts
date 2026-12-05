import "server-only";

import { headers } from "next/headers";

export async function getPublicOrigin(): Promise<string> {
  const configured = originFromConfig(process.env.LINKUP_ORIGIN);
  if (configured) return configured;

  const headerList = await headers();
  const host = headerValue(headerList.get("x-forwarded-host")) ?? headerValue(headerList.get("host"));
  if (!host || /[\s/?#\\]/.test(host)) {
    throw new Error("LinkUp could not determine the request origin. Set LINKUP_ORIGIN.");
  }
  return `${requestProto(headerList.get("x-forwarded-proto"))}://${host}`;
}

export function profileUrl(origin: string, userId: string): string {
  return `${origin.replace(/\/+$/, "")}/u/${encodeURIComponent(userId)}`;
}

function originFromConfig(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("LINKUP_ORIGIN must be an absolute http(s) origin.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("LINKUP_ORIGIN must be an absolute http(s) origin.");
  }
  return url.origin;
}

function headerValue(value: string | null): string | null {
  const first = value?.split(",")[0]?.trim();
  return first || null;
}

function requestProto(value: string | null): "http" | "https" {
  return headerValue(value)?.toLowerCase() === "https" ? "https" : "http";
}
