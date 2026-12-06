import { GraphCanvas } from "@/components/graph-canvas";
import type { LaidOutGraph } from "@/lib/graph-layout";

export function ConnectionGraph({
  scene,
  emphasis = null,
  emptyLabel,
  origin,
}: {
  scene: LaidOutGraph;
  emphasis?: string[] | null;
  emptyLabel?: string;
  origin: string;
}) {
  const empty = !scene.nodes.some((node) => node.role !== "viewer");

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {empty && emptyLabel ? (
        <p className="absolute left-3 top-3 z-10 text-xs text-muted">{emptyLabel}</p>
      ) : null}
      <GraphCanvas scene={scene} emphasis={emphasis} origin={origin} />
    </div>
  );
}
