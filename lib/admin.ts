import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "linkup_admin";

export function adminConfigured(): boolean {
  return Boolean(process.env.LINKUP_ADMIN_SECRET?.trim());
}

export async function isAdmin(): Promise<boolean> {
  const secret = process.env.LINKUP_ADMIN_SECRET?.trim();
  if (!secret) return false;
  const jar = await cookies();
  const value = jar.get(ADMIN_COOKIE)?.value;
  if (!value) return false;
  return safeEqual(value, adminToken(secret));
}

export function adminToken(secret: string): string {
  return createHmac("sha256", secret).update("linkup-admin").digest("hex");
}

export function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
