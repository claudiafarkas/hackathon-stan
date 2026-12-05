import "server-only";

import { getDb, getUser } from "./db";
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
  c.event_id AS event_id, e.name AS event_name
`;

const SOLID_SQL = `
  SELECT ${LINK_COLUMNS}
  FROM connections c
  JOIN users u
    ON u.id = CASE WHEN c.user_a_id = @viewer THEN c.user_b_id ELSE c.user_a_id END
  LEFT JOIN events e ON e.id = c.event_id
  WHERE c.status = 'confirmed'
    AND (c.user_a_id = @viewer OR c.user_b_id = @viewer)
  ORDER BY c.confirmed_at DESC, u.id ASC
`;

const PENDING_SQL = `
  SELECT ${LINK_COLUMNS}
  FROM connections c
  JOIN users u
    ON u.id = CASE WHEN c.user_a_id = @viewer THEN c.user_b_id ELSE c.user_a_id END
  LEFT JOIN events e ON e.id = c.event_id
  WHERE c.status = 'pending'
    AND (c.user_a_id = @viewer OR c.user_b_id = @viewer)
  ORDER BY c.created_at DESC, u.id ASC
  LIMIT 5
`;

// Potentials through a confirmed neighbor are computed, not stored.
const DOTTED_SQL = `
  SELECT ${LINK_COLUMNS}
  FROM connections c
  JOIN users u
    ON u.id = CASE WHEN c.user_a_id = @neighbor THEN c.user_b_id ELSE c.user_a_id END
  LEFT JOIN events e ON e.id = c.event_id
  WHERE c.status = 'confirmed'
    AND (c.user_a_id = @neighbor OR c.user_b_id = @neighbor)
    AND u.id != @viewer
    AND u.id NOT IN (
      SELECT CASE WHEN c2.user_a_id = @viewer THEN c2.user_b_id ELSE c2.user_a_id END
      FROM connections c2
      WHERE c2.status = 'confirmed'
        AND (c2.user_a_id = @viewer OR c2.user_b_id = @viewer)
    )
  ORDER BY c.confirmed_at DESC, u.id ASC
  LIMIT 5
`;

export function getPersonalGraph(viewerId: string): PersonalGraph | null {
  const viewer = getUser(viewerId);
  if (!viewer) return null;

  const db = getDb();
  const solids = db.prepare(SOLID_SQL).all({ viewer: viewerId }) as GraphLink[];
  const pending = db.prepare(PENDING_SQL).all({ viewer: viewerId }) as GraphLink[];
  const dottedFor = db.prepare(DOTTED_SQL);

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
      dotted: dottedFor.all({ viewer: viewerId, neighbor: solid.id }) as GraphLink[],
    })),
    pending,
  };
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
    at: linkKind === "pending" ? link.created_at : link.confirmed_at,
  };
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
