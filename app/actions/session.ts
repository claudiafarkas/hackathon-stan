"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SWITCHER_IDS, getUser } from "@/lib/db";
import { getDemoMode } from "@/lib/mode";
import { SESSION_COOKIE } from "@/lib/session";

const SWITCHABLE_IDS = new Set<string>(SWITCHER_IDS);

export async function signIn(formData: FormData) {
  if (!(await getDemoMode())) redirect("/signup");
  const userId = String(formData.get("userId") ?? "");
  const requestedReturn = String(formData.get("returnTo") ?? "/");
  const returnTo = requestedReturn.startsWith("/") && !requestedReturn.startsWith("//") ? requestedReturn : "/";
  if (SWITCHABLE_IDS.has(userId) && (await getUser(userId))) {
    const jar = await cookies();
    jar.set(SESSION_COOKIE, userId, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  redirect(returnTo);
}
