import { GraphCanvas } from "@/components/graph-canvas";
import { PENDING_COLOR, POTENTIAL_COLOR } from "@/lib/event-color";
import type { GraphLegendEvent } from "@/lib/graph-types";
import type { LaidOutGraph } from "@/lib/graph-layout";

export function ConnectionGraph({
  scene,
  events,
}: {
  scene: LaidOutGraph;
  events: GraphLegendEvent[];
}) {
  const hasSolid = scene.nodes.some((node) => node.role === "solid");
  const hasDotted = scene.nodes.some((node) => node.role === "dotted");
  const hasPending = scene.nodes.some((node) => node.role === "pending");

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {hasSolid || hasDotted || hasPending ? (
        <GraphLegend events={events} showDotted={hasDotted} showPending={hasPending} />
      ) : (
        <p className="absolute left-3 top-3 z-10 text-xs text-muted">No confirmed connections yet.</p>
      )}
      <GraphCanvas scene={scene} />
    </div>
  );
}

function GraphLegend({
  events,
  showDotted,
  showPending,
}: {
  events: GraphLegendEvent[];
  showDotted: boolean;
  showPending: boolean;
}) {
  return (
    <div className="absolute left-3 top-3 z-10 flex max-h-40 w-max max-w-[13rem] flex-col rounded-2xl border border-white/80 bg-white/45 px-3 py-2.5 text-xs font-normal text-muted shadow-[0_8px_24px_rgba(90,70,120,0.12)] backdrop-blur-xl">
      <p className="shrink-0 text-[11px] font-medium text-ink">Legend</p>
      <ul className="mt-2 flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
        {events.map((event) => (
          <li key={event.id} className="flex shrink-0 items-center gap-2">
            <svg width="18" height="8" aria-hidden="true" className="shrink-0">
              <line x1="1" y1="4" x2="17" y2="4" stroke={event.color} strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span className="truncate">{event.name}</span>
          </li>
        ))}
        {showPending ? (
          <li className="flex shrink-0 items-center gap-2">
            <svg width="18" height="8" aria-hidden="true" className="shrink-0">
              <line x1="1" y1="4" x2="17" y2="4" stroke={PENDING_COLOR} strokeWidth="1.35" strokeLinecap="round" />
            </svg>
            Pending
          </li>
        ) : null}
        {showDotted ? (
          <li className="flex shrink-0 items-center gap-2">
            <svg width="18" height="8" aria-hidden="true" className="shrink-0">
              <line
                x1="1"
                y1="4"
                x2="17"
                y2="4"
                stroke={POTENTIAL_COLOR}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeDasharray="1.5 3"
              />
            </svg>
            Potential
          </li>
        ) : null}
      </ul>
    </div>
  );
}
