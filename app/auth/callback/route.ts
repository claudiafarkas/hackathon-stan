import { redirect } from "next/navigation";
import { googleDisplayName, upsertGoogleUser } from "@/lib/account";
import { getDemoMode } from "@/lib/mode";
import { createSupabaseServer } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (await getDemoMode()) redirect("/signup?error=demo");
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (url.searchParams.get("error") || !code) redirect("/signup?error=google");

  const supabase = await createSupabaseServer();
  if (!supabase) redirect("/signup?error=config");
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  const email = data.user?.email?.trim().toLowerCase();
  if (error || !data.user || !email) redirect("/signup?error=google");

  const saved = await upsertGoogleUser({
    id: data.user.id,
    email,
    name: googleDisplayName(email, data.user.user_metadata as Record<string, unknown>),
  });
  redirect(saved.privacy_accepted_at ? "/" : "/privacy");
}
