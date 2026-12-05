import Link from "next/link";
import { ScanProfile } from "@/components/scan-profile";
import { SessionSwitcher } from "@/components/session-switcher";

type Person = {
  id: string;
  name: string;
};

export function AppHeader({
  people,
  currentUserId,
  homeCurrent = false,
}: {
  people: Person[];
  currentUserId: string | null;
  homeCurrent?: boolean;
}) {
  return (
    <header className="sticky top-0 z-30 overflow-hidden border-b border-white/50">
      <div aria-hidden className="banner-wash absolute inset-0" />
      <div aria-hidden className="absolute inset-0 bg-white/25 backdrop-blur-md" />
      <div className="relative mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
        <div className="flex items-center gap-2">
          <Link href="/" className="text-lg font-semibold tracking-tight">
            LinkUp
          </Link>
          <Link
            href="/"
            aria-current={homeCurrent ? "page" : undefined}
            className={`rounded-full px-3.5 py-1.5 text-sm transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
              homeCurrent ? "bg-ink text-white" : "text-ink hover:bg-white"
            }`}
          >
            Home
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {currentUserId ? <ScanProfile /> : null}
          <SessionSwitcher people={people} currentUserId={currentUserId} />
        </div>
      </div>
    </header>
  );
}
