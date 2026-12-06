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
        <div className="flex shrink-0 flex-col justify-center leading-none">
          <Link href="/" className="text-base font-semibold tracking-tight sm:text-lg">
            LinkUp
          </Link>
          <Link
            href="/?welcome=1"
            className="mt-0.5 text-[11px] font-medium text-ink/80 underline-offset-2 hover:text-ink hover:underline sm:text-xs"
          >
            Welcome
          </Link>
        </div>
        <SessionSwitcher people={people} currentUserId={currentUserId} />
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            href="/common-ground"
            className="text-[11px] font-medium text-ink/70 underline-offset-2 hover:text-ink hover:underline sm:text-xs"
          >
            Common Ground
          </Link>
          {currentUserId ? <ScanProfile /> : null}
        </div>
      </div>
    </header>
  );
}
