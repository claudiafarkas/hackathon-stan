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
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        {hasSolid || hasDotted || hasPending ? (
          <GraphLegend events={events} showDotted={hasDotted} showPending={hasPending} />
        ) : (
          <p className="text-sm text-muted">No confirmed connections yet.</p>
        )}
        <p className="text-sm text-muted">Drag to move. Scroll to zoom.</p>
      </div>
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
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
      {events.map((event) => (
        <li key={event.id} className="inline-flex items-center gap-2">
          <svg width="28" height="10" aria-hidden="true" className="shrink-0">
            <line
              x1="1"
              y1="5"
              x2="27"
              y2="5"
              stroke={event.color}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          {event.name}
        </li>
      ))}
      {showPending ? (
        <li className="inline-flex items-center gap-2">
          <svg width="28" height="10" aria-hidden="true" className="shrink-0">
            <line
              x1="1"
              y1="5"
              x2="27"
              y2="5"
              stroke={PENDING_COLOR}
              strokeWidth="1.35"
              strokeLinecap="round"
            />
          </svg>
          Pending
        </li>
      ) : null}
      {showDotted ? (
        <li className="inline-flex items-center gap-2">
          <svg width="28" height="10" aria-hidden="true" className="shrink-0">
            <line
              x1="2"
              y1="5"
              x2="26"
              y2="5"
              stroke={POTENTIAL_COLOR}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray="1.2 5"
            />
          </svg>
          Potential
        </li>
      ) : null}
    </ul>
  );
}
