"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { glassPanel } from "@/components/ui";

export function HomeScreen({
  header,
  defaultOpen,
  graph,
  profile,
}: {
  header: ReactNode;
  defaultOpen: boolean;
  graph: ReactNode;
  profile: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      {header}
      <main className="relative flex min-h-0 flex-1 flex-col">
        <section aria-label="Graph" className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <button
            type="button"
            className="absolute right-3 top-3 z-30 inline-flex h-11 items-center gap-2 rounded-2xl border border-white/80 bg-white/45 px-3 text-sm font-normal text-ink shadow-[0_8px_24px_rgba(90,70,120,0.12)] backdrop-blur-xl transition duration-200 hover:bg-white/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
            aria-expanded={open}
            aria-controls="home-profile"
            onClick={() => setOpen((value) => !value)}
          >
            <MenuIcon open={open} />
            Profile
          </button>
          <div aria-hidden className="pointer-events-none absolute -left-16 top-8 h-72 w-72 rounded-full bg-[#ffb58a]/70 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute left-[28%] top-[42%] h-80 w-80 rounded-full bg-[#cbb6ff]/55 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute bottom-0 left-[8%] h-64 w-64 rounded-full bg-[#9ec8ff]/60 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute top-16 right-[18%] h-56 w-56 rounded-full bg-[#ffb3d1]/55 blur-3xl" />
          <div className="relative flex h-full min-h-0 w-full flex-1 flex-col px-3 py-2 sm:px-4 [@media(min-height:640px)]:sm:px-8 [@media(min-height:640px)]:sm:py-5">
            {graph}
          </div>
        </section>

        {open ? (
          <button
            type="button"
            className="absolute inset-0 z-10 bg-ink/10"
            aria-label="Close profile"
            onClick={() => setOpen(false)}
          />
        ) : null}

        <aside
          id="home-profile"
          aria-label="Profile"
          aria-hidden={!open}
          inert={open ? undefined : true}
          onClick={(event) => {
            const link = (event.target as HTMLElement).closest("a");
            if (link?.getAttribute("href")?.includes("view=table")) setOpen(false);
          }}
          className={`${glassPanel} absolute right-3 top-16 z-20 flex max-h-[calc(100%-5.5rem)] w-[min(17.5rem,calc(100%-4.75rem))] flex-col overflow-hidden px-4 py-4 text-sm transition duration-200 ${
            open ? "translate-x-0" : "pointer-events-none translate-x-[calc(100%+1.5rem)]"
          }`}
        >
          <div className="min-h-0 flex-1 overflow-y-auto">{profile}</div>
          <Link href="/privacy" className="mt-3 shrink-0 text-xs text-ink/40 underline-offset-2 hover:text-ink/70 hover:underline">
            Privacy
          </Link>
        </aside>
      </main>
    </>
  );
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden className="shrink-0">
      {open ? (
        <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      ) : (
        <path
          d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
