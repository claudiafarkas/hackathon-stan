import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import { ScanProfile } from "@/components/scan-profile";
import { SessionSwitcher } from "@/components/session-switcher";

type Person = {
  id: string;
  name: string;
};

export function AppHeader({
  mode,
  people,
  currentUserId,
  currentUserName,
  admin,
}: {
  mode: "demo" | "account";
  people: Person[];
  currentUserId: string | null;
  currentUserName: string | null;
  admin: boolean;
}) {
  const firstName = currentUserName?.split(" ")[0] ?? "";

  return (
    <header className="sticky top-0 z-30 overflow-hidden border-b border-white/50 pt-[env(safe-area-inset-top)]">
      <div aria-hidden className="banner-wash absolute inset-0" />
      <div aria-hidden className="absolute inset-0 bg-white/25 backdrop-blur-md" />
      <div className="relative flex w-full flex-col gap-2.5 px-3 py-3 min-[880px]:flex-row min-[880px]:items-center min-[880px]:gap-3 min-[880px]:px-5 min-[880px]:py-3">
        <div className="flex items-center gap-3">
          <div className="flex shrink-0 flex-col justify-center leading-none">
            <Link href="/" className="text-lg font-semibold tracking-tight">
              LinkUp
            </Link>
            <span className="mt-0.5 flex gap-2 text-xs font-medium">
              <Link href="/?welcome=1" className="text-ink/80 underline-offset-2 hover:text-ink hover:underline">
                Welcome
              </Link>
              {mode === "demo" ? (
                <Link href="/admin" className="text-ink/80 underline-offset-2 hover:text-ink hover:underline">
                  Demo
                </Link>
              ) : admin ? (
                <Link href="/admin" className="text-ink/80 underline-offset-2 hover:text-ink hover:underline">
                  Admin
                </Link>
              ) : null}
            </span>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2 min-[880px]:hidden">
            <HeaderActions mode={mode} currentUserId={currentUserId} currentUserName={currentUserName} />
          </div>
        </div>
        {mode === "demo" ? (
          <div className="min-w-0 overflow-x-auto min-[880px]:flex-1">
            <SessionSwitcher people={people} currentUserId={currentUserId} />
          </div>
        ) : currentUserName ? (
          <span className="truncate text-sm text-muted">{firstName}</span>
        ) : null}
        <div className="ml-auto hidden shrink-0 items-center gap-3 min-[880px]:flex">
          <HeaderActions mode={mode} currentUserId={currentUserId} currentUserName={currentUserName} />
        </div>
      </div>
    </header>
  );
}

function HeaderActions({
  mode,
  currentUserId,
  currentUserName,
}: {
  mode: "demo" | "account";
  currentUserId: string | null;
  currentUserName: string | null;
}) {
  return (
    <>
      <Link
        href="/common-ground"
        className="text-xs font-medium text-ink/70 underline-offset-2 hover:text-ink hover:underline"
      >
        Common Ground
      </Link>
      {currentUserId ? <ScanProfile /> : null}
      {mode === "account" ? (
        currentUserName ? (
          <form action={signOut}>
            <button
              type="submit"
              className="rounded-full px-3 py-1 text-sm text-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
            >
              Sign out
            </button>
          </form>
        ) : (
          <Link href="/signup" className="rounded-full bg-ink px-4 py-1.5 text-sm text-white">
            Sign in
          </Link>
        )
      ) : null}
    </>
  );
}
