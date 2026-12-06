import { GraphStage } from "@/components/graph-stage";
import type { GraphLegendEvent, GraphTableRow } from "@/lib/graph-types";
import type { LaidOutGraph } from "@/lib/graph-layout";

export function GraphWorkspace({
  view,
  name,
  scene,
  rows,
  events,
  connectError,
  origin,
}: {
  view: "graph" | "table";
  name: string | undefined;
  scene: LaidOutGraph;
  rows: GraphTableRow[];
  events: GraphLegendEvent[];
  connectError?: string;
  origin: string;
}) {
  return (
    <GraphStage
      view={view}
      name={name}
      scene={scene}
      rows={rows}
      events={events}
      connectError={connectError}
      origin={origin}
    />
  );
}
