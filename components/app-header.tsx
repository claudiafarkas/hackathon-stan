import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import { AppNav } from "@/components/app-nav";
import { ScanProfile } from "@/components/scan-profile";
import { SessionSwitcher } from "@/components/session-switcher";

type Person = { id: string; name: string };

export function AppHeader({ mode, people, currentUserId, currentUserName, admin }: { mode: "demo" | "account"; people: Person[]; currentUserId: string | null; currentUserName: string | null; admin: boolean }) {
  return <header className="sticky top-0 z-30 border-b border-white/70 bg-white/55 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
    <div className="mx-auto flex min-h-14 w-full items-center gap-3 px-3 py-2 sm:px-5">
      <Link href="/" className="shrink-0 text-lg font-semibold tracking-tight">LinkUp</Link>
      <div className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]"><AppNav /></div>
      <div className="hidden shrink-0 items-center gap-3 min-[760px]:flex">
        {mode === "demo" ? <SessionSwitcher people={people} currentUserId={currentUserId} /> : null}
        {currentUserId ? <ScanProfile /> : null}
        {mode === "account" ? currentUserName ? <form action={signOut}><button type="submit" className="text-sm text-muted hover:text-ink">Sign out</button></form> : <Link href="/signup" className="rounded-full bg-ink px-4 py-2 text-sm text-white">Sign in</Link> : null}
        {admin || mode === "demo" ? <Link href="/admin" className="text-xs text-muted hover:text-ink">{mode === "demo" ? "Demo" : "Admin"}</Link> : null}
      </div>
    </div>
    <div className="flex items-center justify-between gap-3 border-t border-white/60 px-3 py-2 min-[760px]:hidden">
      {mode === "demo" ? <SessionSwitcher people={people} currentUserId={currentUserId} /> : <span className="truncate text-xs text-muted">{currentUserName}</span>}
      <div className="flex items-center gap-2">{currentUserId ? <ScanProfile /> : null}{admin || mode === "demo" ? <Link href="/admin" className="text-xs text-muted">{mode === "demo" ? "Demo" : "Admin"}</Link> : null}</div>
    </div>
  </header>;
}
