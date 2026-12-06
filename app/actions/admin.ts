"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, adminConfigured, adminToken, isAdmin, safeEqual } from "@/lib/admin";
import { setDemoMode } from "@/lib/mode";

const cookie = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: process.env.NODE_ENV === "production",
  maxAge: 60 * 60 * 24 * 30,
};

export async function unlockAdmin(formData: FormData) {
  const secret = process.env.LINKUP_ADMIN_SECRET?.trim();
  const given = String(formData.get("secret") ?? "");
  if (!secret || !safeEqual(given, secret)) redirect("/admin?error=secret");
  const jar = await cookies();
  jar.set(ADMIN_COOKIE, adminToken(secret), cookie);
  redirect("/admin");
}

export async function lockAdmin() {
  const jar = await cookies();
  jar.delete(ADMIN_COOKIE);
  redirect("/admin");
}

export async function chooseSiteMode(formData: FormData) {
  if (!adminConfigured() || !(await isAdmin())) redirect("/admin?error=secret");
  const mode = String(formData.get("mode") ?? "");
  if (mode !== "on" && mode !== "off") redirect("/admin");
  await setDemoMode(mode === "on");
  redirect("/admin");
}
