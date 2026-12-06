import Link from "next/link";
import { chooseSiteMode, lockAdmin, unlockAdmin } from "@/app/actions/admin";
import { adminConfigured, isAdmin } from "@/lib/admin";
import { getDemoMode } from "@/lib/mode";
import { primaryButton, secondaryButton } from "@/components/ui";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const configured = adminConfigured();
  const admin = configured && (await isAdmin());
  const demo = await getDemoMode();

  return (
    <div className="min-h-dvh bg-paper">
      <header className="flex items-center justify-between px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-4 sm:px-8">
        <Link href="/" className="text-base font-semibold tracking-tight">
          LinkUp
        </Link>
        <Link href="/privacy" className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
          Privacy
        </Link>
      </header>
      <main className="mx-auto w-full max-w-lg px-5 pt-10 pb-16 sm:px-8">
        <p className="text-sm font-medium text-teal">Admin</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">One site, two ways in.</h1>
        <p className="mt-4 text-base leading-relaxed text-muted">
          Demo is Sarah and John, for showing the graph. Accounts lets someone continue with Google,
          then agree to the privacy policy. The switch changes this deployment for everyone. It
          keeps the same database.
        </p>
        {!configured ? (
          <p className="mt-6 text-sm leading-relaxed text-ink">
            Set LINKUP_ADMIN_SECRET on this server, then open this page again.
          </p>
        ) : admin ? (
          <div className="mt-8">
            <form action={chooseSiteMode} className="flex flex-wrap gap-2">
              <button
                type="submit"
                name="mode"
                value="on"
                aria-pressed={demo}
                className={demo ? primaryButton : secondaryButton}
              >
                Demo
              </button>
              <button
                type="submit"
                name="mode"
                value="off"
                aria-pressed={!demo}
                className={demo ? secondaryButton : primaryButton}
              >
                Accounts
              </button>
            </form>
            <p className="mt-4 text-sm text-muted">
              {demo
                ? "Demo is on. Continue opens Sarah and John's graph."
                : "Accounts is on. Continue opens a Google sign-in."}
            </p>
            <Link href="/" className={`${primaryButton} mt-6 h-11 px-5`}>
              Continue
            </Link>
            <form action={lockAdmin} className="mt-6">
              <button type="submit" className="text-sm text-blue underline-offset-4 hover:underline">
                Lock admin
              </button>
            </form>
          </div>
        ) : (
          <form action={unlockAdmin} className="mt-8">
            <label className="block text-sm text-muted" htmlFor="admin-secret">
              Admin secret
            </label>
            <input
              id="admin-secret"
              name="secret"
              type="password"
              autoComplete="current-password"
              className="mt-2 h-11 w-full rounded-full border border-line bg-white px-4 text-sm text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
            />
            <button type="submit" className={`${primaryButton} mt-4 h-11 px-5`}>
              Continue
            </button>
            {error === "secret" ? (
              <p className="mt-3 text-sm text-ink" role="alert">
                That secret didn't match.
              </p>
            ) : null}
          </form>
        )}
      </main>
    </div>
  );
}
