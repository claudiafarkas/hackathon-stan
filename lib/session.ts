import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { hasAcceptedPrivacy } from "@/lib/account";
import { getUser, type User } from "@/lib/db";
import { getDemoMode } from "@/lib/mode";
import { createSupabaseServer } from "@/lib/supabase";

export const SESSION_COOKIE = "linkup_user";

export async function getCurrentUser(): Promise<User | null> {
  if (!(await getDemoMode())) return googleUser();
  const jar = await cookies();
  const id = jar.get(SESSION_COOKIE)?.value;
  if (!id) return null;
  return getUser(id);
}

async function googleUser(): Promise<User | null> {
  const supabase = await createSupabaseServer();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return getUser(data.user.id);
}

export async function requireAccount(): Promise<void> {
  if (await getDemoMode()) return;
  const user = await getCurrentUser();
  if (!user) redirect("/signup");
  if (!(await hasAcceptedPrivacy(user.id))) redirect("/privacy");
}
