"use client";

import { useState } from "react";
import Link from "next/link";
import { ConnectionGraph } from "@/components/connection-graph";
import { MiniNetworkBoard } from "@/components/mini-networks";
import { formatEventTime } from "@/lib/format";
import type { GraphLegendEvent, GraphTableRow } from "@/lib/graph-types";
import type { LaidOutGraph, LaidOutNode } from "@/lib/graph-layout";

type Reach = "mine" | "through";
type People = "everyone" | "close";

type Filters = {
  query: string;
  reach: Reach;
  people: People;
  hiddenEvents: string[];
  focusNetworks: string[];
  hidePrivate: boolean;
};

const DEFAULT_FILTERS: Filters = {
  query: "",
  reach: "through",
  people: "everyone",
  hiddenEvents: [],
  focusNetworks: [],
  hidePrivate: false,
};

export function GraphStage({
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
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [sheetOpen, setSheetOpen] = useState(false);
  const filtered = filterGraph(scene, filters);
  const totalPeople = peopleIn(scene.nodes);
  const shownPeople = peopleIn(filtered.nodes);
  const total = totalPeople.size;
  const shown = [...shownPeople].filter((id) => totalPeople.has(id)).length;
  const visibleIds = new Set(
    filtered.nodes
      .filter((node) => node.personId && node.role !== "hub" && node.role !== "member")
      .map((node) => node.personId as string),
  );
  const visibleRows = rows.filter((row) => visibleIds.has(row.personId));
  const chips = eventChips(scene, events);
  const hasPrivate = scene.nodes.some((node) => node.private);
  const changed = !sameFilters(filters, DEFAULT_FILTERS);
  const title = name ? `${name}'s graph` : "Graph";
  const graphPeople = peopleOnGraph(scene.nodes);
  const emphasis =
    filters.focusNetworks.length === 0
      ? null
      : scene.networks.filter((network) => filters.focusNetworks.includes(network.id)).flatMap((network) => network.memberIds);
  const controlProps = {
    view,
    title,
    connectError,
    filters,
    chips,
    nodes: scene.nodes,
    networks: scene.networks,
    people: graphPeople,
    hasPrivate,
    shown,
    total,
    changed,
    onChange: setFilters,
    onCloseSheet: () => setSheetOpen(false),
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center gap-2 pr-28 [@media(min-width:880px)_and_(min-height:640px)]:hidden">
        <button
          type="button"
          className="inline-flex h-11 items-center gap-2 rounded-2xl border border-white/80 bg-white/70 px-3 text-sm text-ink shadow-[0_8px_24px_rgba(90,70,120,0.1)] backdrop-blur-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
          aria-expanded={sheetOpen}
          onClick={() => setSheetOpen(true)}
        >
          Filters
          {changed ? <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-blue" /> : null}
        </button>
        <p className="min-w-0 truncate text-xs text-muted">
          Showing {shown} of {total}
        </p>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 [@media(min-width:880px)_and_(min-height:640px)]:flex-row">
        <aside className="hidden min-h-0 w-[17.5rem] shrink-0 flex-col overflow-hidden rounded-[28px] border border-white/80 bg-white/72 p-4 shadow-[0_16px_40px_rgba(90,70,120,0.08)] backdrop-blur-xl [@media(min-width:880px)_and_(min-height:640px)]:flex">
          <FilterControls {...controlProps} />
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col [@media(min-width:880px)_and_(min-height:640px)]:pt-12">
          {view === "graph" ? (
            <ConnectionGraph
              scene={filtered}
              emphasis={emphasis}
              origin={origin}
              emptyLabel={total === 0 ? "No confirmed connections yet." : undefined}
            />
          ) : visibleRows.length === 0 ? (
            <p className="mt-6 text-sm text-muted">
              {rows.length === 0 ? "No connections yet." : "Nothing matches these filters."}
            </p>
          ) : (
            <GraphTable rows={visibleRows} />
          )}
        </div>
      </div>

      {sheetOpen ? (
        <div className="fixed inset-0 z-40 flex items-end [@media(min-width:880px)_and_(min-height:640px)]:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-ink/15"
            aria-label="Close filters"
            onClick={() => setSheetOpen(false)}
          />
          <div className="relative flex h-[min(36rem,86dvh)] w-full flex-col overflow-hidden rounded-t-[28px] border border-white/80 bg-[#fbfafc] px-4 pt-3 pb-4 shadow-[0_-12px_40px_rgba(90,70,120,0.12)]">
            <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
            <FilterControls {...controlProps} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function FilterControls({
  view,
  title,
  connectError,
  filters,
  chips,
  nodes,
  networks,
  people,
  hasPrivate,
  shown,
  total,
  changed,
  onChange,
  onCloseSheet,
}: {
  view: "graph" | "table";
  title: string;
  connectError?: string;
  filters: Filters;
  chips: GraphLegendEvent[];
  nodes: LaidOutNode[];
  networks: LaidOutGraph["networks"];
  people: { id: string; name: string }[];
  hasPrivate: boolean;
  shown: number;
  total: number;
  changed: boolean;
  onChange: (filters: Filters) => void;
  onCloseSheet: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0">
        <div role="tablist" aria-label="Switch view" className="flex w-fit rounded-full bg-paper p-0.5">
          <ViewTab label="Graph" href={viewHref("graph", connectError)} selected={view === "graph"} />
          <ViewTab label="Table" href={viewHref("table", connectError)} selected={view === "table"} />
        </div>
        <h2 className="mt-4 text-[1.65rem] font-semibold leading-tight tracking-tight text-ink">{title}</h2>
        <label className="mt-3 block">
          <span className="sr-only">Find a person</span>
          <input
            value={filters.query}
            onChange={(event) => onChange({ ...filters, query: event.target.value })}
            placeholder="Find a person"
            aria-label="Find a person"
            className="h-10 w-full rounded-full border border-line bg-white/80 px-3 text-sm text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
          />
        </label>
      </div>

      <div className="mt-4 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]">
        <fieldset className="min-w-0 border-0 p-0">
          <legend className="text-xs text-muted">Reach</legend>
          <div className="mt-2 flex w-fit rounded-full bg-paper p-0.5">
            <Choice pressed={filters.reach === "mine"} onClick={() => onChange({ ...filters, reach: "mine" })}>
              My people
            </Choice>
            <Choice pressed={filters.reach === "through"} onClick={() => onChange({ ...filters, reach: "through" })}>
              Through them
            </Choice>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted">Through them means people your connections know.</p>
        </fieldset>

        <fieldset className="min-w-0 border-0 p-0">
          <legend className="text-xs text-muted">People</legend>
          <div className="mt-2 flex w-fit rounded-full bg-paper p-0.5">
            <Choice pressed={filters.people === "everyone"} onClick={() => onChange({ ...filters, people: "everyone" })}>
              Everyone
            </Choice>
            <Choice pressed={filters.people === "close"} onClick={() => onChange({ ...filters, people: "close" })}>
              Close friends
            </Choice>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Close friends are marked from a person's card. That stays off the public network.
          </p>
        </fieldset>

        <fieldset className="min-w-0 border-0 p-0">
          <legend className="text-xs text-muted">Where you met</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {chips.map((chip) => (
              <CountChip
                key={chip.id}
                on={!filters.hiddenEvents.includes(chip.id)}
                color={chip.color}
                label={chip.name}
                count={countPeople(nodes, (node) => node.eventId === chip.id)}
                onClick={() =>
                  onChange({
                    ...filters,
                    hiddenEvents: filters.hiddenEvents.includes(chip.id)
                      ? filters.hiddenEvents.filter((id) => id !== chip.id)
                      : [...filters.hiddenEvents, chip.id],
                  })
                }
              />
            ))}
            {hasPrivate ? (
              <CountChip
                on={!filters.hidePrivate}
                color="#6d727c"
                label="Private"
                count={countPeople(nodes, (node) => node.private)}
                onClick={() => onChange({ ...filters, hidePrivate: !filters.hidePrivate })}
              />
            ) : null}
          </div>
        </fieldset>

        <MiniNetworkBoard
          networks={networks}
          people={people}
          focusedIds={filters.focusNetworks}
          onToggleFocus={(networkId) =>
            onChange({
              ...filters,
              focusNetworks: filters.focusNetworks.includes(networkId)
                ? filters.focusNetworks.filter((id) => id !== networkId)
                : [...filters.focusNetworks, networkId],
            })
          }
        />

        <p className="text-xs leading-relaxed text-muted">
          A solid line is a real connection, kept on the path you came through. A dashed line is someone you could still reach. Arrow keys move between people.
        </p>
      </div>

      <div className="shrink-0 border-t border-line/80 pt-3">
        <p className="text-sm text-ink">
          Showing {shown} of {total} {total === 1 ? "person" : "people"}
        </p>
        <button
          type="button"
          onClick={() => onChange(DEFAULT_FILTERS)}
          disabled={!changed}
          className="mt-2 text-sm text-blue underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:text-muted disabled:no-underline"
        >
          Reset
        </button>
        <button
          type="button"
          onClick={onCloseSheet}
          className="mt-3 inline-flex h-11 w-full items-center justify-center rounded-2xl bg-ink text-sm text-white [@media(min-width:880px)_and_(min-height:640px)]:hidden"
        >
          Done
        </button>
      </div>
    </div>
  );
}

function CountChip({
  on,
  color,
  label,
  count,
  onClick,
}: {
  on: boolean;
  color: string;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-sm transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
        on ? "border-transparent text-white shadow-[0_4px_14px_rgba(90,70,120,0.12)]" : "border-line bg-white/55 text-muted"
      }`}
      style={on ? { backgroundColor: color } : undefined}
    >
      {on ? (
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="shrink-0">
          <path d="M2 6.2 4.6 8.8 10 3.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      ) : (
        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full opacity-40" style={{ backgroundColor: color }} />
      )}
      <span className="truncate">{label}</span>
      <span className={`tabular-nums ${on ? "text-white/85" : ""}`}>{count}</span>
    </button>
  );
}

function Choice({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`h-10 rounded-full px-3 text-sm transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
        pressed ? "bg-white text-ink shadow-[0_4px_14px_rgba(90,70,120,0.1)]" : "text-muted hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function ViewTab({ label, href, selected }: { label: string; href: string; selected: boolean }) {
  return (
    <Link
      href={href}
      role="tab"
      aria-selected={selected}
      className={`rounded-full px-3.5 py-1.5 text-sm transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
        selected ? "bg-ink text-white" : "text-muted hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );
}

function GraphTable({ rows }: { rows: GraphTableRow[] }) {
  return (
    <div className="mt-2 min-h-0 flex-1 overflow-auto rounded-[28px] border border-white/80 bg-white/72 p-4 shadow-[0_16px_40px_rgba(90,70,120,0.08)] backdrop-blur-xl">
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
                  <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
                  {row.personName}
                </Link>
              </td>
              <td className="py-3 pr-4 text-muted">
                {row.kind === "confirmed" ? "Confirmed" : row.kind === "pending" ? "Pending" : "Potential"}
              </td>
              <td className="py-3 pr-4">
                {row.eventName ? (
                  <span className="inline-flex items-center gap-2">
                    <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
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

function eventChips(scene: LaidOutGraph, events: GraphLegendEvent[]): GraphLegendEvent[] {
  const present = new Map<string, GraphLegendEvent>();
  for (const node of scene.nodes) {
    if (!node.eventId || !node.eventName) continue;
    present.set(node.eventId, { id: node.eventId, name: node.eventName, color: node.color });
  }
  const ordered = events.filter((event) => present.has(event.id));
  for (const chip of present.values()) {
    if (!ordered.some((event) => event.id === chip.id)) ordered.push(chip);
  }
  return ordered;
}

function filterGraph(scene: LaidOutGraph, filters: Filters): LaidOutGraph {
  const visible = new Set(scene.nodes.filter((node) => keepNode(node, filters)).map((node) => node.id));
  let changed = true;
  while (changed) {
    changed = false;
    for (const node of scene.nodes) {
      if (!visible.has(node.id) || node.role === "viewer") continue;
      const parents = scene.edges.filter((edge) => edge.toId === node.id).map((edge) => edge.fromId);
      if (parents.length > 0 && parents.every((parent) => !visible.has(parent))) {
        visible.delete(node.id);
        changed = true;
      }
    }
  }
  applyQuery(scene, visible, filters.query);
  return {
    nodes: scene.nodes.filter((node) => visible.has(node.id)),
    edges: scene.edges.filter((edge) => visible.has(edge.fromId) && visible.has(edge.toId)),
    viewBox: scene.viewBox,
    networks: scene.networks,
  };
}

function applyQuery(scene: LaidOutGraph, visible: Set<string>, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return;
  const matched = new Set<string>();
  for (const node of scene.nodes) {
    if (!visible.has(node.id)) continue;
    if (node.role === "viewer" || node.name.toLowerCase().includes(needle)) matched.add(node.id);
  }
  let grew = true;
  while (grew) {
    grew = false;
    for (const edge of scene.edges) {
      if (matched.has(edge.toId) && visible.has(edge.fromId) && !matched.has(edge.fromId)) {
        matched.add(edge.fromId);
        grew = true;
      }
    }
  }
  for (const id of [...visible]) {
    if (!matched.has(id)) visible.delete(id);
  }
}

function peopleIn(nodes: LaidOutNode[]): Set<string> {
  const ids = new Set<string>();
  for (const node of nodes) {
    if (!node.personId || node.role === "viewer" || node.role === "hub") continue;
    ids.add(node.personId);
  }
  return ids;
}

function peopleOnGraph(nodes: LaidOutNode[]): { id: string; name: string }[] {
  const people: { id: string; name: string }[] = [];
  const seen = new Set<string>();
  for (const node of nodes) {
    if (!node.personId || node.role === "viewer" || node.role === "hub" || node.role === "member") continue;
    if (seen.has(node.personId)) continue;
    seen.add(node.personId);
    people.push({ id: node.personId, name: node.name });
  }
  people.sort((a, b) => a.name.localeCompare(b.name));
  return people;
}

function countPeople(nodes: LaidOutNode[], match: (node: LaidOutNode) => boolean): number {
  const ids = new Set<string>();
  for (const node of nodes) {
    if (!node.personId || node.role === "viewer" || node.role === "hub" || !match(node)) continue;
    ids.add(node.personId);
  }
  return ids.size;
}

function keepNode(node: LaidOutNode, filters: Filters): boolean {
  if (node.role === "viewer") return true;
  if (filters.people === "close" && !node.closeFriend) return false;
  if (filters.reach === "mine" && node.linkKind === "potential") return false;
  if (filters.hidePrivate && node.private) return false;
  if (node.eventId && filters.hiddenEvents.includes(node.eventId)) return false;
  return true;
}

function sameFilters(a: Filters, b: Filters): boolean {
  return (
    a.query === b.query &&
    a.reach === b.reach &&
    a.people === b.people &&
    a.hidePrivate === b.hidePrivate &&
    a.hiddenEvents.length === b.hiddenEvents.length &&
    a.hiddenEvents.every((id) => b.hiddenEvents.includes(id)) &&
    a.focusNetworks.length === b.focusNetworks.length &&
    a.focusNetworks.every((id) => b.focusNetworks.includes(id))
  );
}

function viewHref(view: "graph" | "table", connectError?: string): string {
  const params = new URLSearchParams();
  if (view === "table") params.set("view", "table");
  if (connectError) params.set("connectError", connectError);
  const query = params.toString();
  return query ? `/?${query}` : "/";
}
