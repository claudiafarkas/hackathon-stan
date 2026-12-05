"use server";

import { cookies } from "next/headers";
import { WELCOME_COOKIE, welcomeCookie } from "@/lib/welcome";

export async function rememberWelcome() {
  const jar = await cookies();
  jar.set(WELCOME_COOKIE, "1", welcomeCookie);
}
