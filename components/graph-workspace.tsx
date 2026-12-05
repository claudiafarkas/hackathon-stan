import Link from "next/link";
import { ConnectionGraph } from "@/components/connection-graph";
import { formatEventTime } from "@/lib/format";
import type { GraphLegendEvent, GraphTableRow } from "@/lib/graph-types";
import type { LaidOutGraph } from "@/lib/graph-layout";

export function GraphWorkspace({
  view,
  name,
  scene,
  rows,
  events,
  connectError,
}: {
  view: "graph" | "table";
  name: string | undefined;
  scene: LaidOutGraph;
  rows: GraphTableRow[];
  events: GraphLegendEvent[];
  connectError?: string;
}) {
  const title = name ? `${name}'s ${view}` : view === "graph" ? "Graph" : "Table";

  return (
    <>
      <div
        role="tablist"
        aria-label="Switch view"
        className="flex w-fit rounded-full border border-line bg-white/80 p-1 shadow-[0_1px_2px_rgba(22,24,29,0.04)]"
      >
        <ViewTab
          label="Graph"
          href={viewHref("graph", connectError)}
          selected={view === "graph"}
        />
        <ViewTab
          label="Table"
          href={viewHref("table", connectError)}
          selected={view === "table"}
        />
      </div>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h2>
      {view === "graph" ? (
        <ConnectionGraph scene={scene} events={events} />
      ) : (
        <GraphTable rows={rows} />
      )}
    </>
  );
}

function viewHref(view: "graph" | "table", connectError?: string): string {
  const params = new URLSearchParams();
  if (view === "table") params.set("view", "table");
  if (connectError) params.set("connectError", connectError);
  const query = params.toString();
  return query ? `/?${query}` : "/";
}

function ViewTab({
  label,
  href,
  selected,
}: {
  label: string;
  href: string;
  selected: boolean;
}) {
  return (
    <Link
      href={href}
      role="tab"
      aria-selected={selected}
      className={`rounded-full px-4 py-1.5 text-sm transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
        selected ? "bg-ink text-white" : "text-muted hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );
}

function GraphTable({ rows }: { rows: GraphTableRow[] }) {
  if (rows.length === 0) {
    return <p className="mt-6 text-sm text-muted">No connections yet.</p>;
  }

  return (
    <div className="mt-6 min-h-0 flex-1 overflow-auto">
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
        <thead>
          <tr className="text-muted">
            <th scope="col" className="py-2 pr-4 font-medium">
              Person
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Link
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Event
            </th>
            <th scope="col" className="py-2 font-medium">
              When
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-line/80">
              <td className="py-3 pr-4">
                <Link
                  href={`/u/${row.personId}`}
                  className="inline-flex items-center gap-2 font-medium underline-offset-4 hover:underline"
                >
                  <span
                    aria-hidden
                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: row.color }}
                  />
                  {row.personName}
                </Link>
              </td>
              <td className="py-3 pr-4 text-muted">
                {row.kind === "confirmed" ? "Confirmed" : row.kind === "pending" ? "Pending" : "Potential"}
              </td>
              <td className="py-3 pr-4">
                {row.eventName ? (
                  <span className="inline-flex items-center gap-2">
                    <span
                      aria-hidden
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: row.color }}
                    />
                    {row.eventName}
                  </span>
                ) : (
                  <span className="text-muted">—</span>
                )}
              </td>
              <td className="py-3 text-muted">{row.at ? formatEventTime(row.at) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
