"use server";

import { redirect } from "next/navigation";
import { acceptPrivacy } from "@/lib/account";
import { getDemoMode } from "@/lib/mode";
import { getPublicOrigin } from "@/lib/origin";
import { getCurrentUser } from "@/lib/session";
import { createSupabaseServer } from "@/lib/supabase";

export async function startGoogleSignIn() {
  if (await getDemoMode()) redirect("/signup?error=demo");
  const supabase = await createSupabaseServer();
  if (!supabase) redirect("/signup?error=config");
  const origin = await getPublicOrigin();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback`,
      scopes: "openid email profile",
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect("/signup?error=google");
  redirect(data.url);
}

export async function agreeToPrivacy() {
  if (await getDemoMode()) redirect("/");
  const user = await getCurrentUser();
  if (!user) redirect("/signup");
  await acceptPrivacy(user.id);
  redirect("/");
}

export async function signOut() {
  const demo = await getDemoMode();
  if (!demo) {
    const supabase = await createSupabaseServer();
    if (supabase) await supabase.auth.signOut();
  }
  redirect(demo ? "/" : "/signup");
}
