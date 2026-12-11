import { PENDING_COLOR } from "./event-color";

export type LayoutLinkKind = "confirmed" | "pending" | "potential";

export type LayoutPerson = {
  id: string;
  name: string;
  email: string;
  linkedin_url: string | null;
  industry: string | null;
  title: string | null;
  color: string;
  eventName: string | null;
  eventId: string | null;
  viewerPublic: boolean;
  viewerClose: boolean;
  viewerRequested: boolean;
  at: string | null;
  linkKind: LayoutLinkKind;
};

export type LayoutBranch = LayoutPerson & {
  degree: number;
  real: boolean;
  dotted: LayoutBranch[];
};

export type LayoutGraph = {
  viewer: LayoutPerson;
  solids: LayoutBranch[];
  pending: LayoutPerson[];
};

const RADIUS = 250;
const CAMERA = 3.5;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const BOUNDS_PAD = 36;

export type GraphRole = "viewer" | "solid" | "dotted" | "pending" | "hub" | "member";

export type MiniNetworkPerson = {
  id: string;
  name: string;
  email: string;
  linkedin_url: string | null;
  industry: string | null;
  title: string | null;
};

export type MiniNetworkInput = {
  id: string;
  name: string;
  color: string;
  members: MiniNetworkPerson[];
};

export type GraphNetwork = {
  id: string;
  name: string;
  color: string;
  memberIds: string[];
};

export type LaidOutNode = {
  id: string;
  name: string;
  email: string;
  linkedin_url: string | null;
  industry: string | null;
  title: string | null;
  role: GraphRole;
  linkKind: LayoutLinkKind | "you";
  color: string;
  eventName: string | null;
  eventId: string | null;
  closeFriend: boolean;
  private: boolean;
  awaitingThem: boolean;
  personId: string | null;
  networkId: string | null;
  networkName: string | null;
  degree: number;
  summary: string;
  x: number;
  y: number;
  z: number;
  scale: number;
  radius: number;
  labelX: number;
  labelY: number;
  labelAnchor: "start" | "middle" | "end";
};

export type LaidOutEdge = {
  fromId: string;
  toId: string;
  kind: "solid" | "dotted" | "pending" | "network";
  color: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  opacity: number;
  shaded: boolean;
};

export type LaidOutGraph = {
  nodes: LaidOutNode[];
  edges: LaidOutEdge[];
  viewBox: string;
  networks: GraphNetwork[];
};

type Vec3 = { x: number; y: number; z: number };

export function layoutPersonalGraph(graph: LayoutGraph): LaidOutGraph {
  const nodes: LaidOutNode[] = [];
  const edges: LaidOutEdge[] = [];
  const byId = new Map<string, LaidOutNode>();

  const viewerPoint = project({ x: 0, y: 0, z: 0.08 });
  const viewer = placeNode(graph.viewer, "viewer", viewerPoint, "", 0);
  nodes.push(viewer);
  byId.set(viewer.id, viewer);

  const count = graph.solids.length;
  graph.solids.forEach((solid, index) => {
    const direction = solidDirection(index, count);
    const solidNode = placeNode(solid, "solid", project(direction), branchSummary(solid, null), solid.degree);
    nodes.push(solidNode);
    byId.set(solidNode.id, solidNode);
    edges.push(link("solid", viewer, solidNode, solid.color, !solid.viewerPublic));
    placeFurther(solid.dotted, solidNode, direction, nodes, edges, byId);
  });

  graph.pending.forEach((person, index) => {
    const existing = byId.get(person.id);
    if (existing) {
      if (person.viewerRequested) existing.awaitingThem = true;
      return;
    }
    const direction = solidDirection(
      count + index,
      Math.max(count + graph.pending.length, 1),
    );
    const node = placeNode(
      { ...person, color: PENDING_COLOR },
      "pending",
      project(scale(direction, 1.05)),
      "Waiting to confirm.",
      1,
    );
    nodes.push(node);
    byId.set(node.id, node);
    edges.push(link("pending", viewer, node, PENDING_COLOR));
  });

  const confirmedNames = graph.solids.map((solid) => solid.name);
  viewer.summary =
    confirmedNames.length === 0
      ? "No confirmed connections yet."
      : `Confirmed with ${joinNames(confirmedNames)}.`;

  separate(nodes);
  anchorLabels(nodes);
  for (const edge of edges) {
    const from = byId.get(edge.fromId);
    const to = byId.get(edge.toId);
    if (!from || !to) continue;
    edge.x1 = from.x;
    edge.y1 = from.y;
    edge.x2 = to.x;
    edge.y2 = to.y;
  }

  nodes.sort((left, right) => left.z - right.z || left.id.localeCompare(right.id));
  return { nodes, edges, viewBox: viewBoxFor(nodes), networks: [] };
}

export function withMiniNetworks(scene: LaidOutGraph, networks: MiniNetworkInput[]): LaidOutGraph {
  return {
    ...scene,
    networks: networks.map((network) => ({
      id: network.id,
      name: network.name,
      color: network.color,
      memberIds: network.members.map((member) => member.id),
    })),
  };
}

function placeFurther(
  people: LayoutBranch[],
  parent: LaidOutNode,
  parentDir: Vec3,
  nodes: LaidOutNode[],
  edges: LaidOutEdge[],
  byId: Map<string, LaidOutNode>,
) {
  const fresh = people.filter((person) => !byId.has(person.id));
  const basis = tangentBasis(parentDir);
  fresh.forEach((person, index) => {
    const along = (index - (fresh.length - 1) / 2) * (0.62 / Math.max(1, person.degree - 1));
    const lift = (index % 2 === 0 ? 1 : -1) * Math.abs(along) * 0.28;
    const distance = 1 + (person.degree - 1) * 0.55;
    const position = add(scale(parentDir, distance), scale(basis.tangent, along), scale(basis.bitangent, lift));
    const node = placeNode(
      person,
      "dotted",
      project(position),
      branchSummary(person, parent.name),
      person.degree,
    );
    nodes.push(node);
    byId.set(node.id, node);
    edges.push(link(person.real ? "solid" : "dotted", parent, node, person.color));
    placeFurther(person.dotted, node, normalize(position), nodes, edges, byId);
  });
}

function branchSummary(person: LayoutBranch, parentName: string | null): string {
  const further = person.dotted.map((child) => child.name);
  if (person.degree <= 1) {
    return further.length === 0
      ? "Confirmed with you."
      : `Confirmed with you. Further along: ${joinNames(further)}.`;
  }
  const through = parentName ? ` through ${parentName}` : "";
  if (person.real) {
    const opened = further.length === 0 ? "" : ` Further along: ${joinNames(further)}.`;
    return `A real connection, still ${person.degree} apart${through}.${opened}`;
  }
  return `Potential introduction. ${person.degree} apart${through}.`;
}

function separate(nodes: LaidOutNode[]) {
  const minDist = 124;
  for (let pass = 0; pass < 30; pass += 1) {
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const left = nodes[i];
        const right = nodes[j];
        if (!left || !right) continue;
        let dx = right.x - left.x;
        let dy = right.y - left.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        if (dist >= minDist) continue;
        const push = (minDist - dist) / 2;
        dx /= dist;
        dy /= dist;
        left.x = round(left.x - dx * push);
        left.y = round(left.y - dy * push);
        right.x = round(right.x + dx * push);
        right.y = round(right.y + dy * push);
      }
    }
  }
}

function anchorLabels(nodes: LaidOutNode[]) {
  let cx = 0;
  let cy = 0;
  for (const node of nodes) {
    cx += node.x;
    cy += node.y;
  }
  cx /= nodes.length || 1;
  cy /= nodes.length || 1;

  for (const node of nodes) {
    if (node.role === "viewer") {
      node.labelX = node.x;
      node.labelY = round(node.y + node.radius + 13);
      node.labelAnchor = "middle";
      continue;
    }
    const dx = node.x - cx;
    const dy = node.y - cy;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const gap = node.radius + 9;
    node.labelX = round(node.x + ux * gap);
    node.labelY = round(node.y + uy * gap);
    node.labelAnchor = ux >= 0.3 ? "start" : ux <= -0.3 ? "end" : "middle";
  }
}

function solidDirection(index: number, count: number): Vec3 {
  if (count <= 0) return { x: 0, y: 1, z: 0 };
  const y = count === 1 ? 0.2 : 1 - (2 * index + 1) / count;
  const ring = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = index * GOLDEN;
  return {
    x: Math.cos(theta) * ring,
    y: y * 0.92,
    z: Math.sin(theta) * ring,
  };
}

function tangentBasis(direction: Vec3): { tangent: Vec3; bitangent: Vec3 } {
  const helper = Math.abs(direction.y) > 0.85 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
  let tangent = normalize(cross(helper, direction));
  if (tangent.x < 0 || (tangent.x === 0 && tangent.y < 0)) tangent = scale(tangent, -1);
  return { tangent, bitangent: normalize(cross(direction, tangent)) };
}

function project(position: Vec3): { x: number; y: number; z: number; scale: number } {
  const perspective = CAMERA / (CAMERA - position.z);
  return {
    x: round(position.x * RADIUS * perspective),
    y: round(-position.y * RADIUS * perspective),
    z: round(position.z),
    scale: round(perspective),
  };
}

function placeNode(
  person: LayoutPerson,
  role: GraphRole,
  point: { x: number; y: number; z: number; scale: number },
  summary: string,
  degree: number,
): LaidOutNode {
  const labelOnRight = point.x >= -8;
  return {
    id: person.id,
    name: person.name,
    email: person.email,
    linkedin_url: person.linkedin_url,
    industry: person.industry,
    title: person.title,
    role,
    linkKind: role === "viewer" ? "you" : person.linkKind,
    color: person.color,
    eventName: person.eventName,
    eventId: person.eventId,
    closeFriend: person.viewerClose,
    private: role === "solid" && !person.viewerPublic,
    awaitingThem: false,
    personId: person.id,
    networkId: null,
    networkName: null,
    degree,
    summary,
    x: point.x,
    y: point.y,
    z: point.z,
    scale: point.scale,
    radius: round((role === "viewer" ? 7.5 : 4.8) * point.scale),
    labelX: round(point.x + (labelOnRight ? 11 : -11)),
    labelY: point.y,
    labelAnchor: labelOnRight ? "start" : "end",
  };
}

function link(
  kind: "solid" | "dotted" | "pending",
  from: LaidOutNode,
  to: LaidOutNode,
  color: string,
  shaded = false,
): LaidOutEdge {
  const depth = (from.z + to.z) / 2;
  const opacity = shaded
    ? 0.28
    : kind === "pending"
      ? 0.9
      : Math.min(1, Math.max(0.38, 0.55 + depth * 0.35));
  return {
    fromId: from.id,
    toId: to.id,
    kind,
    color,
    x1: from.x,
    y1: from.y,
    x2: to.x,
    y2: to.y,
    opacity: round(opacity),
    shaded,
  };
}

function viewBoxFor(nodes: LaidOutNode[]): string {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of nodes) {
    const labelWidth = Math.max(108, node.name.length * 6.6);
    const labelLeft =
      node.labelAnchor === "start"
        ? node.labelX
        : node.labelAnchor === "end"
          ? node.labelX - labelWidth
          : node.labelX - labelWidth / 2;
    const labelRight =
      node.labelAnchor === "start"
        ? node.labelX + labelWidth
        : node.labelAnchor === "end"
          ? node.labelX
          : node.labelX + labelWidth / 2;
    minX = Math.min(minX, node.x - node.radius, labelLeft);
    maxX = Math.max(maxX, node.x + node.radius, labelRight);
    minY = Math.min(minY, node.y - node.radius, node.labelY - 8);
    maxY = Math.max(maxY, node.y + node.radius, node.labelY + 24);
  }
  if (!Number.isFinite(minX)) return "-200 -200 400 400";
  const left = round(minX - BOUNDS_PAD);
  const top = round(minY - BOUNDS_PAD);
  const right = round(maxX + BOUNDS_PAD);
  const bottom = round(maxY + BOUNDS_PAD);
  return `${left} ${top} ${round(right - left)} ${round(bottom - top)}`;
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

function add(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  return { x: a.x + b.x + c.x, y: a.y + b.y + c.y, z: a.z + b.z + c.z };
}

function scale(value: Vec3, factor: number): Vec3 {
  return { x: value.x * factor, y: value.y * factor, z: value.z * factor };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normalize(value: Vec3): Vec3 {
  const len = Math.hypot(value.x, value.y, value.z) || 1;
  return scale(value, 1 / len);
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
