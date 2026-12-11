"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Graph" },
  { href: "/common-ground", label: "Common Ground" },
  { href: "/profile", label: "Profile" },
] as const;

export function AppNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Primary" className="flex items-center rounded-full border border-white/80 bg-white/45 p-1 backdrop-blur-xl">
      {TABS.map((tab) => {
        const active = tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
        return <Link key={tab.href} href={tab.href} aria-current={active ? "page" : undefined} className={`rounded-full px-3 py-1.5 text-xs transition sm:px-4 sm:text-sm ${active ? "bg-ink text-white" : "text-muted hover:text-ink"}`}>{tab.label}</Link>;
      })}
    </nav>
  );
}
