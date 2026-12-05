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
}: {
  people: Person[];
  currentUserId: string | null;
}) {
  return (
    <header className="sticky top-0 z-30 overflow-hidden border-b border-white/50">
      <div aria-hidden className="banner-wash absolute inset-0" />
      <div aria-hidden className="absolute inset-0 bg-white/25 backdrop-blur-md" />
      <div className="relative flex w-full flex-nowrap items-center justify-start gap-2 px-3 py-2 sm:gap-3 sm:px-5 sm:py-3">
        <Link href="/" className="shrink-0 text-base font-semibold tracking-tight sm:text-lg">
          LinkUp
        </Link>
        <SessionSwitcher people={people} currentUserId={currentUserId} />
        {currentUserId ? (
          <div className="ml-auto">
            <ScanProfile />
          </div>
        ) : null}
      </div>
    </header>
  );
}
