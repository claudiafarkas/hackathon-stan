import Link from "next/link";
import { redirect } from "next/navigation";
import { startGoogleSignIn } from "@/app/actions/auth";
import { hasAcceptedPrivacy } from "@/lib/account";
import { getDemoMode } from "@/lib/mode";
import { getCurrentUser } from "@/lib/session";
import { supabaseConfigured } from "@/lib/supabase";
import { primaryButton } from "@/components/ui";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  demo: "This demo still signs in as Sarah or John. Google accounts open when demo mode is off.",
  config: "Google sign-in needs a Supabase URL and anon key on this server.",
  google: "Google didn't finish signing you in. Try again.",
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const demo = await getDemoMode();
  const ready = !demo && supabaseConfigured();
  if (!demo) {
    const user = await getCurrentUser();
    if (user && (await hasAcceptedPrivacy(user.id))) redirect("/");
    if (user) redirect("/privacy");
  }

  return (
    <div className="min-h-dvh bg-paper">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <Link href="/" className="text-base font-semibold tracking-tight">
          LinkUp
        </Link>
        <Link href="/privacy" className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
          Privacy
        </Link>
      </header>
      <main className="mx-auto w-full max-w-lg px-5 pt-10 pb-16 sm:px-8 sm:pt-16">
        <p className="text-sm font-medium text-teal">Create an account</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Your graph needs a person.</h1>
        <p className="mt-4 text-base leading-relaxed text-muted">
          LinkUp starts with an account because the graph belongs to you. Google is only used to
          know your name and email. LinkUp does not read your Gmail.
        </p>
        <ol className="mt-8 flex flex-col gap-4 text-sm leading-relaxed">
          <li>
            <span className="font-medium text-ink">1. Continue with Google.</span>{" "}
            <span className="text-muted">That creates the account.</span>
          </li>
          <li>
            <span className="font-medium text-ink">2. Read the privacy policy.</span>{" "}
            <span className="text-muted">The graph stays closed until you agree.</span>
          </li>
          <li>
            <span className="font-medium text-ink">3. Meet someone and both confirm.</span>{" "}
            <span className="text-muted">Looking at a profile does not connect you.</span>
          </li>
        </ol>
        <form action={startGoogleSignIn} className="mt-8">
          <button type="submit" className={`${primaryButton} h-12 px-6 disabled:opacity-60`} disabled={!ready}>
            Continue with Google
          </button>
        </form>
        {demo ? (
          <p className="mt-4 text-sm leading-relaxed text-muted">
            The site is in demo. Sarah and John stay on the home screen. An admin can switch the
            same site to Accounts. That uses this database and this deployment.
          </p>
        ) : !supabaseConfigured() ? (
          <p className="mt-4 text-sm leading-relaxed text-muted">
            Add the Supabase URL and anon key, and turn on the Google provider there, before this
            button can start.
          </p>
        ) : null}
        {error && ERRORS[error] ? (
          <p className="mt-4 text-sm text-ink" role="alert">
            {ERRORS[error]}
          </p>
        ) : null}
        <p className="mt-8 text-sm text-muted">
          The policy is the next page.{" "}
          <Link href="/privacy" className="text-blue underline-offset-4 hover:underline">
            Read it first
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
