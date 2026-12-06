import type { Metadata } from "next";
import Link from "next/link";
import { agreeToPrivacy } from "@/app/actions/auth";
import { hasAcceptedPrivacy } from "@/lib/account";
import { getDemoMode } from "@/lib/mode";
import { getCurrentUser } from "@/lib/session";
import { primaryButton } from "@/components/ui";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy · LinkUp",
  description: "What LinkUp stores when you create an account.",
};

export default async function PrivacyPage() {
  const demo = await getDemoMode();
  const user = demo ? null : await getCurrentUser();
  const accepted = user ? await hasAcceptedPrivacy(user.id) : false;

  return (
    <div className="min-h-dvh bg-paper">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <Link href="/" className="text-base font-semibold tracking-tight">
          LinkUp
        </Link>
        <Link href="/signup" className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
          Create an account
        </Link>
      </header>
      <main className="mx-auto w-full max-w-lg px-5 pt-8 pb-16 sm:px-8">
        <p className="text-sm font-medium text-teal">Privacy</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">What LinkUp keeps</h1>
        <div className="mt-6 flex flex-col gap-5 text-sm leading-relaxed text-ink">
          <p>
            An account is your name and email from Google. LinkUp asks for those only. It does not
            ask to read your Gmail, contacts, or calendar.
          </p>
          <p>
            After that, LinkUp stores what you add: a LinkedIn link if you set one, events you
            choose to log, connections you both confirm, and mini networks you create. A new
            connection stays private on your side until you move it to your public network. Other
            people see only the connections you have marked public. Close friends stay off that
            public network.
          </p>
          <p>
            Looking at someone does not create a connection. LinkUp does not rank people, sell this
            information, or show ads.
          </p>
          <p>
            Signing out ends the session on this browser. It does not delete the account. The
            account stays so your graph is here the next time you sign in with the same Google
            account.
          </p>
        </div>
        {user && !accepted ? (
          <form action={agreeToPrivacy} className="mt-8">
            <button type="submit" className={`${primaryButton} h-12 px-6`}>
              Agree and continue
            </button>
            <p className="mt-3 text-sm text-muted">The graph opens after this.</p>
          </form>
        ) : (
          <p className="mt-8 text-sm">
            <Link
              href={accepted ? "/" : demo ? "/" : "/signup"}
              className="text-blue underline-offset-4 hover:underline"
            >
              {accepted ? "Back to your graph" : demo ? "Back to the demo" : "Create an account"}
            </Link>
          </p>
        )}
      </main>
    </div>
  );
}
