"use client";

import dynamic from "next/dynamic";
import type { LaidOutGraph } from "@/lib/graph-layout";

const Graph3D = dynamic(() => import("@/components/graph-3d").then((module) => module.Graph3D), {
  ssr: false,
  loading: () => <div className="flex min-h-0 flex-1 items-center justify-center text-sm text-muted">Loading graph…</div>,
});

export function ConnectionGraph({ scene, emphasis = null, emptyLabel, origin, searchQuery = "" }: { scene: LaidOutGraph; emphasis?: string[] | null; emptyLabel?: string; origin: string; searchQuery?: string }) {
  const empty = !scene.nodes.some((node) => node.role !== "viewer");
  return <div className="relative flex min-h-0 flex-1 flex-col">{empty && emptyLabel ? <p className="absolute left-3 top-3 z-10 text-xs text-muted">{emptyLabel}</p> : null}<Graph3D scene={scene} emphasis={emphasis} origin={origin} searchQuery={searchQuery}/></div>;
}
