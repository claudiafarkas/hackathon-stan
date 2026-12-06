import "server-only";

import { getUser, query, type User } from "./db";
import { eventColor } from "./event-color";
import type { LayoutGraph, LayoutPerson } from "./graph-layout";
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
};

export type ReachablePerson = {
  id: string;
  name: string;
  viaId: string;
  viaName: string;
};

export type GraphSolid = GraphLink & {
  dotted: GraphLink[];
};

export type PersonalGraph = {
  viewer: GraphPerson;
  solids: GraphSolid[];
  pending: GraphLink[];
};

const LINK_COLUMNS = `
  u.id AS id, u.name AS name, u.email AS email, u.linkedin_url AS linkedin_url,
  u.industry AS industry, u.title AS title,
  c.confirmed_at AS confirmed_at, c.created_at AS created_at,
  c.event_id AS event_id, e.name AS event_name,
  CASE WHEN c.user_a_id = $1 THEN c.user_a_public ELSE c.user_b_public END AS viewer_public,
  CASE WHEN c.user_a_id = $1 THEN c.user_a_close ELSE c.user_b_close END AS viewer_close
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

// Potentials through a confirmed neighbor are computed, not stored.
// One query returns each neighbor's five newest, in that same order.
const DOTTED_SQL = `
  WITH viewer_confirmed AS (
    SELECT CASE WHEN c.user_a_id = $1 THEN c.user_b_id ELSE c.user_a_id END AS person_id
    FROM connections c
    WHERE c.status = 'confirmed'
      AND (c.user_a_id = $1 OR c.user_b_id = $1)
  )
  SELECT
    ranked.neighbor_id,
    ranked.id, ranked.name, ranked.email, ranked.linkedin_url, ranked.industry, ranked.title,
    ranked.confirmed_at, ranked.created_at, ranked.event_id, ranked.event_name,
    ranked.viewer_public, ranked.viewer_close
  FROM (
    SELECT
      vc.person_id AS neighbor_id,
      u.id AS id, u.name AS name, u.email AS email, u.linkedin_url AS linkedin_url,
      u.industry AS industry, u.title AS title,
      c.confirmed_at AS confirmed_at, c.created_at AS created_at,
      c.event_id AS event_id, e.name AS event_name,
      TRUE AS viewer_public,
      FALSE AS viewer_close,
      ROW_NUMBER() OVER (
        PARTITION BY vc.person_id
        ORDER BY c.confirmed_at DESC, u.id ASC
      ) AS rn
    FROM viewer_confirmed vc
    JOIN connections c
      ON c.status = 'confirmed'
     AND (c.user_a_id = vc.person_id OR c.user_b_id = vc.person_id)
    JOIN users u
      ON u.id = CASE WHEN c.user_a_id = vc.person_id THEN c.user_b_id ELSE c.user_a_id END
    LEFT JOIN events e ON e.id = c.event_id
    WHERE u.id <> $1
      AND u.id NOT IN (SELECT person_id FROM viewer_confirmed)
      AND (
        (c.user_a_id = vc.person_id AND c.user_a_public)
        OR (c.user_b_id = vc.person_id AND c.user_b_public)
      )
  ) ranked
  WHERE ranked.rn <= 5
  ORDER BY ranked.neighbor_id, ranked.rn
`;

export async function getPersonalGraph(
  viewerId: string,
  knownViewer?: User | null,
): Promise<PersonalGraph | null> {
  const viewer = knownViewer?.id === viewerId ? knownViewer : await getUser(viewerId);
  if (!viewer) return null;

  const [solids, pending, dottedRows] = await Promise.all([
    query<GraphLink>(SOLID_SQL, [viewerId]).then((rows) => rows.map(normalizeLink)),
    query<GraphLink>(PENDING_SQL, [viewerId]).then((rows) => rows.map(normalizeLink)),
    query<GraphLink & { neighbor_id: string }>(DOTTED_SQL, [viewerId]).then((rows) =>
      rows.map((row) => ({ ...normalizeLink(row), neighbor_id: row.neighbor_id })),
    ),
  ]);
  const dottedByNeighbor = new Map<string, GraphLink[]>();
  for (const row of dottedRows) {
    const list = dottedByNeighbor.get(row.neighbor_id) ?? [];
    const { neighbor_id: _neighborId, ...person } = row;
    list.push(person);
    dottedByNeighbor.set(row.neighbor_id, list);
  }

  return {
    viewer: {
      id: viewer.id,
      name: viewer.name,
      email: viewer.email,
      linkedin_url: viewer.linkedin_url,
      industry: viewer.industry,
      title: viewer.title,
    },
    solids: solids.map((solid) => ({
      ...solid,
      dotted: dottedByNeighbor.get(solid.id) ?? [],
    })),
    pending,
  };
}

export function graphCounts(graph: PersonalGraph): { connections: number; reachable: number } {
  const reachable = new Set<string>();
  for (const solid of graph.solids) {
    for (const person of solid.dotted) reachable.add(person.id);
  }
  return { connections: graph.solids.length, reachable: reachable.size };
}

export function reachablePeople(graph: PersonalGraph): ReachablePerson[] {
  const seen = new Set<string>();
  const rows: ReachablePerson[] = [];
  for (const solid of graph.solids) {
    const viaName = solid.name.split(/\s+/)[0] || solid.name;
    for (const person of solid.dotted) {
      if (seen.has(person.id)) continue;
      seen.add(person.id);
      rows.push({ id: person.id, name: person.name, viaId: solid.id, viaName });
    }
  }
  return rows;
}

export function toLayoutGraph(graph: PersonalGraph): LayoutGraph {
  return {
    viewer: layoutPerson(graph.viewer, "confirmed"),
    solids: graph.solids.map((solid) => ({
      ...layoutLink(solid, "confirmed"),
      dotted: solid.dotted.map((person) => layoutLink(person, "potential")),
    })),
    pending: graph.pending.map((person) => layoutLink(person, "pending")),
  };
}

export function graphTableRows(graph: PersonalGraph): GraphTableRow[] {
  const rows: GraphTableRow[] = [];
  const seen = new Set<string>();

  for (const solid of graph.solids) {
    rows.push(tableRow(solid, "confirmed", solid.confirmed_at));
    seen.add(solid.id);
  }
  for (const person of graph.pending) {
    if (seen.has(person.id)) continue;
    rows.push(tableRow(person, "pending", person.created_at));
    seen.add(person.id);
  }
  for (const solid of graph.solids) {
    for (const person of solid.dotted) {
      if (seen.has(person.id)) continue;
      rows.push(tableRow(person, "potential", person.confirmed_at));
      seen.add(person.id);
    }
  }
  return rows;
}

export function graphLegendEvents(graph: PersonalGraph): GraphLegendEvent[] {
  const events = new Map<string, GraphLegendEvent>();
  const add = (eventId: string | null, eventName: string | null) => {
    if (!eventId || !eventName || events.has(eventId)) return;
    events.set(eventId, { id: eventId, name: eventName, color: eventColor(eventId) });
  };

  for (const solid of graph.solids) {
    add(solid.event_id, solid.event_name);
    for (const person of solid.dotted) add(person.event_id, person.event_name);
  }
  for (const person of graph.pending) add(person.event_id, person.event_name);
  return [...events.values()];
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
    at: linkKind === "pending" ? link.created_at : link.confirmed_at,
  };
}

function normalizeLink<T extends GraphLink>(row: T): T {
  const raw = row as T & { viewer_public: unknown; viewer_close: unknown };
  return {
    ...row,
    viewer_public: asBool(raw.viewer_public),
    viewer_close: asBool(raw.viewer_close),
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
    color: "#16181d",
    eventName: null,
    eventId: null,
    viewerPublic: true,
    viewerClose: false,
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
