import "server-only";

import { getUser, query, type User } from "./db";
import { eventColor } from "./event-color";
import { arrangeIntroduction, findIntroNode, pairKey, type IntroNode } from "./graph-degrees";
import type { LayoutBranch, LayoutGraph, LayoutPerson } from "./graph-layout";
import type { GraphLegendEvent, GraphTableRow } from "./graph-types";

export type { GraphLegendEvent, GraphTableRow } from "./graph-types";

export type GraphPerson = {
  id: string;
  name: string;
  email: string;
  linkedin_url: string | null;
  industry: string | null;
  title: string | null;
};

export type GraphLink = GraphPerson & {
  confirmed_at: string | null;
  created_at: string;
  event_id: string | null;
  event_name: string | null;
  viewer_public: boolean;
  viewer_close: boolean;
  viewer_requested: boolean;
};

export type ReachablePerson = {
  id: string;
  name: string;
  viaId: string;
  viaName: string;
};

export type GraphBranch = IntroNode<GraphLink>;

export type GraphSolid = GraphBranch;

export type PersonalGraph = {
  viewer: GraphPerson;
  solids: GraphBranch[];
  pending: GraphLink[];
};

const LINK_COLUMNS = `
  u.id AS id, u.name AS name, u.email AS email, u.linkedin_url AS linkedin_url,
  u.industry AS industry, u.title AS title,
  c.confirmed_at AS confirmed_at, c.created_at AS created_at,
  c.event_id AS event_id, e.name AS event_name,
  CASE WHEN c.user_a_id = $1 THEN c.user_a_public ELSE c.user_b_public END AS viewer_public,
  CASE WHEN c.user_a_id = $1 THEN c.user_a_close ELSE c.user_b_close END AS viewer_close,
  (c.requested_by = $1) AS viewer_requested
`;

const SOLID_SQL = `
  SELECT ${LINK_COLUMNS}
  FROM connections c
  JOIN users u
    ON u.id = CASE WHEN c.user_a_id = $1 THEN c.user_b_id ELSE c.user_a_id END
  LEFT JOIN events e ON e.id = c.event_id
  WHERE c.status = 'confirmed'
    AND (c.user_a_id = $1 OR c.user_b_id = $1)
  ORDER BY c.confirmed_at DESC, u.id ASC
`;

const PENDING_SQL = `
  SELECT ${LINK_COLUMNS}
  FROM connections c
  JOIN users u
    ON u.id = CASE WHEN c.user_a_id = $1 THEN c.user_b_id ELSE c.user_a_id END
  LEFT JOIN events e ON e.id = c.event_id
  WHERE c.status = 'pending'
    AND (c.user_a_id = $1 OR c.user_b_id = $1)
  ORDER BY c.created_at DESC, u.id ASC
  LIMIT 5
`;

const PUBLIC_NEIGHBOR_SQL = `
  SELECT
    src.id AS from_id,
    u.id AS id, u.name AS name, u.email AS email, u.linkedin_url AS linkedin_url,
    u.industry AS industry, u.title AS title,
    c.confirmed_at AS confirmed_at, c.created_at AS created_at,
    c.event_id AS event_id, e.name AS event_name,
    TRUE AS viewer_public,
    FALSE AS viewer_close,
    FALSE AS viewer_requested
  FROM unnest(string_to_array($1, '|')) AS src(id)
  JOIN connections c
    ON c.status = 'confirmed'
   AND (c.user_a_id = src.id OR c.user_b_id = src.id)
   AND (
     (c.user_a_id = src.id AND c.user_a_public)
     OR (c.user_b_id = src.id AND c.user_b_public)
   )
  JOIN users u
    ON u.id = CASE WHEN c.user_a_id = src.id THEN c.user_b_id ELSE c.user_a_id END
  LEFT JOIN events e ON e.id = c.event_id
  WHERE u.id <> $2
  ORDER BY src.id, c.confirmed_at DESC, u.id ASC
`;

const DIRECT_PAIR_SQL = `
  SELECT user_a_id, user_b_id
  FROM connections
  WHERE status = 'confirmed'
    AND user_a_id = ANY(string_to_array($1, '|'))
    AND user_b_id = ANY(string_to_array($1, '|'))
`;

export async function getPersonalGraph(
  viewerId: string,
  knownViewer?: User | null,
): Promise<PersonalGraph | null> {
  const viewer = knownViewer?.id === viewerId ? knownViewer : await getUser(viewerId);
  if (!viewer) return null;

  const [directs, pending] = await Promise.all([
    query<GraphLink>(SOLID_SQL, [viewerId]).then((rows) => rows.map(normalizeLink)),
    query<GraphLink>(PENDING_SQL, [viewerId]).then((rows) => rows.map(normalizeLink)),
  ]);
  const directIds = directs.map((person) => person.id);
  const [pairs, neighborRows] =
    directIds.length === 0
      ? [[], []]
      : await Promise.all([
          query<{ user_a_id: string; user_b_id: string }>(DIRECT_PAIR_SQL, [directIds.join("|")]),
          query<GraphLink & { from_id: string }>(PUBLIC_NEIGHBOR_SQL, [directIds.join("|"), viewerId]).then((rows) =>
            rows.map((row) => ({ ...normalizeLink(row), from_id: row.from_id })),
          ),
        ]);
  const linked = new Set(pairs.map((pair) => pairKey(pair.user_a_id, pair.user_b_id)));
  const publicNeighbors = new Map<string, GraphLink[]>();
  for (const row of neighborRows) {
    const list = publicNeighbors.get(row.from_id) ?? [];
    const { from_id: _fromId, ...person } = row;
    list.push(person);
    publicNeighbors.set(row.from_id, list);
  }
  const oldestFirst = [...directs].sort((left, right) => (left.confirmed_at ?? "").localeCompare(right.confirmed_at ?? ""));

  return {
    viewer: {
      id: viewer.id,
      name: viewer.name,
      email: viewer.email,
      linkedin_url: viewer.linkedin_url,
      industry: viewer.industry,
      title: viewer.title,
    },
    solids: arrangeIntroduction(oldestFirst, linked, publicNeighbors),
    pending,
  };
}

export function findGraphBranch(graph: PersonalGraph, id: string): GraphBranch | null {
  return findIntroNode(graph.solids, id);
}

export function graphCounts(graph: PersonalGraph): { connections: number; reachable: number } {
  let connections = 0;
  let reachable = 0;
  walkBranches(graph.solids, (person) => {
    if (person.real) connections += 1;
    else reachable += 1;
  });
  return { connections, reachable };
}

export function reachablePeople(graph: PersonalGraph): ReachablePerson[] {
  const rows: ReachablePerson[] = [];
  const visit = (people: GraphBranch[], via: GraphBranch | null) => {
    for (const person of people) {
      if (!person.real && via) {
        const viaName = via.name.split(/\s+/)[0] || via.name;
        rows.push({ id: person.id, name: person.name, viaId: via.id, viaName });
      }
      visit(person.dotted, person);
    }
  };
  visit(graph.solids, null);
  return rows;
}

export function toLayoutGraph(graph: PersonalGraph): LayoutGraph {
  return {
    viewer: layoutPerson(graph.viewer, "confirmed"),
    solids: graph.solids.map((solid) => layoutBranch(solid)),
    pending: graph.pending.map((person) => layoutLink(person, "pending")),
  };
}

export function graphTableRows(graph: PersonalGraph): GraphTableRow[] {
  const rows: GraphTableRow[] = [];
  const seen = new Set<string>();

  walkBranches(graph.solids, (person) => {
    if (seen.has(person.id)) return;
    rows.push(tableRow(person, person.real ? "confirmed" : "potential", person.confirmed_at));
    seen.add(person.id);
  });
  for (const person of graph.pending) {
    if (seen.has(person.id)) {
      const index = rows.findIndex((row) => row.personId === person.id);
      if (index >= 0) rows[index] = tableRow(person, "pending", person.created_at);
      continue;
    }
    rows.push(tableRow(person, "pending", person.created_at));
    seen.add(person.id);
  }
  return rows;
}

export function graphLegendEvents(graph: PersonalGraph): GraphLegendEvent[] {
  const events = new Map<string, GraphLegendEvent>();
  const add = (eventId: string | null, eventName: string | null) => {
    if (!eventId || !eventName || events.has(eventId)) return;
    events.set(eventId, { id: eventId, name: eventName, color: eventColor(eventId) });
  };

  walkBranches(graph.solids, (person) => add(person.event_id, person.event_name));
  for (const person of graph.pending) add(person.event_id, person.event_name);
  return [...events.values()];
}

function layoutBranch(person: GraphBranch): LayoutBranch {
  return {
    ...layoutLink(person, person.real ? "confirmed" : "potential"),
    degree: person.degree,
    real: person.real,
    dotted: person.dotted.map((child) => layoutBranch(child)),
  };
}

function walkBranches(people: readonly GraphBranch[], visit: (person: GraphBranch) => void): void {
  for (const person of people) {
    visit(person);
    walkBranches(person.dotted, visit);
  }
}

function layoutLink(
  link: GraphLink,
  linkKind: LayoutPerson["linkKind"],
): LayoutPerson {
  return {
    ...layoutPerson(link, linkKind),
    color: eventColor(link.event_id),
    eventName: link.event_name,
    eventId: link.event_id,
    viewerPublic: linkKind === "confirmed" ? link.viewer_public : true,
    viewerClose: linkKind === "confirmed" ? link.viewer_close : false,
    viewerRequested: link.viewer_requested,
    at: linkKind === "pending" ? link.created_at : link.confirmed_at,
  };
}

function normalizeLink<T extends GraphLink>(row: T): T {
  const raw = row as T & { viewer_public: unknown; viewer_close: unknown; viewer_requested: unknown };
  return {
    ...row,
    viewer_public: asBool(raw.viewer_public),
    viewer_close: asBool(raw.viewer_close),
    viewer_requested: asBool(raw.viewer_requested),
  };
}

function asBool(value: unknown): boolean {
  return value === true || value === "t" || value === "true" || value === 1;
}

function layoutPerson(
  person: GraphPerson,
  linkKind: LayoutPerson["linkKind"],
): LayoutPerson {
  return {
    id: person.id,
    name: person.name,
    email: person.email,
    linkedin_url: person.linkedin_url,
    industry: person.industry,
    title: person.title,
    color: "#111114",
    eventName: null,
    eventId: null,
    viewerPublic: true,
    viewerClose: false,
    viewerRequested: false,
    at: null,
    linkKind,
  };
}

function tableRow(
  link: GraphLink,
  kind: GraphTableRow["kind"],
  at: string | null,
): GraphTableRow {
  return {
    id: `${kind}:${link.id}`,
    personId: link.id,
    personName: link.name,
    kind,
    eventId: link.event_id,
    eventName: link.event_name,
    at,
    color: eventColor(link.event_id),
  };
}
