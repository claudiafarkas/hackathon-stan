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
  at: string | null;
  linkKind: LayoutLinkKind;
};

export type LayoutGraph = {
  viewer: LayoutPerson;
  solids: Array<
    LayoutPerson & {
      dotted: LayoutPerson[];
    }
  >;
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
  personId: string | null;
  networkId: string | null;
  networkName: string | null;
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
  const via = new Map<string, string[]>();

  const viewerPoint = project({ x: 0, y: 0, z: 0.08 });
  const viewer = placeNode(graph.viewer, "viewer", viewerPoint, "");
  nodes.push(viewer);
  byId.set(viewer.id, viewer);

  const count = graph.solids.length;
  graph.solids.forEach((solid, index) => {
    const direction = solidDirection(index, count);
    const solidPoint = project(direction);
    const solidNode = placeNode(solid, "solid", solidPoint, "");
    nodes.push(solidNode);
    byId.set(solidNode.id, solidNode);
    edges.push(link("solid", viewer, solidNode, solid.color, !solid.viewerPublic));

    const fresh = solid.dotted.filter((person) => !byId.has(person.id));
    const basis = tangentBasis(direction);
    fresh.forEach((person, dotIndex) => {
      const along = (dotIndex - (fresh.length - 1) / 2) * 0.62;
      const lift = ((dotIndex % 2 === 0 ? 1 : -1) * Math.abs(along)) * 0.28;
      const position = add(
        scale(direction, 1.48),
        scale(basis.tangent, along),
        scale(basis.bitangent, lift),
      );
      const dotted = placeNode(person, "dotted", project(position), "");
      nodes.push(dotted);
      byId.set(dotted.id, dotted);
    });

    for (const person of solid.dotted) {
      const target = byId.get(person.id);
      if (!target) continue;
      const parents = via.get(person.id) ?? [];
      parents.push(solid.name);
      via.set(person.id, parents);
      edges.push(link("dotted", solidNode, target, person.color));
    }
  });

  graph.pending.forEach((person, index) => {
    if (byId.has(person.id)) return;
    const direction = solidDirection(
      count + index,
      Math.max(count + graph.pending.length, 1),
    );
    const node = placeNode(
      { ...person, color: PENDING_COLOR },
      "pending",
      project(scale(direction, 1.05)),
      "Waiting to confirm.",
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

  for (const solid of graph.solids) {
    const node = byId.get(solid.id);
    if (!node) continue;
    const dottedNames = solid.dotted
      .map((person) => byId.get(person.id)?.name)
      .filter((name): name is string => Boolean(name));
    node.summary =
      dottedNames.length === 0
        ? "Confirmed with you."
        : `Confirmed with you. Most recently connected with ${joinNames(dottedNames)}.`;
  }

  for (const [id, names] of via) {
    const node = byId.get(id);
    if (!node) continue;
    node.summary = `Most recently connected with ${joinNames(names)}.`;
  }

  for (const person of graph.pending) {
    const node = byId.get(person.id);
    if (!node || node.role !== "dotted") continue;
    const through = via.get(person.id);
    node.summary = through
      ? `Potential connection. Most recently connected with ${joinNames(through)}.`
      : "Potential connection.";
  }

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
  const listed = networks.map((network) => ({
    id: network.id,
    name: network.name,
    color: network.color,
    memberIds: network.members.map((member) => member.id),
  }));
  if (networks.length === 0) return { ...scene, networks: listed };

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of scene.nodes) {
    minX = Math.min(minX, node.x);
    maxX = Math.max(maxX, node.x);
    minY = Math.min(minY, node.y);
    maxY = Math.max(maxY, node.y);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const span = Math.max(maxX - minX, maxY - minY, 220);
  const orbit = span / 2 + 230;
  const nodes = [...scene.nodes];
  const edges = [...scene.edges];

  networks.forEach((network, index) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / networks.length;
    const hubX = round(cx + Math.cos(angle) * orbit);
    const hubY = round(cy + Math.sin(angle) * orbit * 0.78);
    const hub = clusterNode({
      id: `hub:${network.id}`,
      personId: null,
      name: network.name,
      email: "",
      linkedin_url: null,
      industry: null,
      title: null,
      role: "hub",
      color: network.color,
      networkId: network.id,
      networkName: network.name,
      summary:
        network.members.length === 0
          ? "No one in this network yet."
          : `${network.members.length === 1 ? "1 person" : `${network.members.length} people`} in this network.`,
      x: hubX,
      y: hubY,
      radius: 8,
    });
    hub.labelX = hub.x;
    hub.labelY = round(hub.y + hub.radius + 14);
    hub.labelAnchor = "middle";
    nodes.push(hub);

    network.members.forEach((member, memberIndex) => {
      const memberAngle =
        network.members.length === 1
          ? Math.PI / 2
          : -Math.PI / 2 + (memberIndex * 2 * Math.PI) / network.members.length;
      const node = clusterNode({
        id: `net:${network.id}:${member.id}`,
        personId: member.id,
        name: member.name,
        email: member.email,
        linkedin_url: member.linkedin_url,
        industry: member.industry,
        title: member.title,
        role: "member",
        color: network.color,
        networkId: network.id,
        networkName: network.name,
        summary: `In ${network.name}.`,
        x: round(hubX + Math.cos(memberAngle) * 62),
        y: round(hubY + Math.sin(memberAngle) * 62),
        radius: 4.8,
      });
      const dx = node.x - hubX;
      const dy = node.y - hubY;
      const len = Math.hypot(dx, dy) || 1;
      node.labelX = round(node.x + (dx / len) * (node.radius + 10));
      node.labelY = round(node.y + (dy / len) * (node.radius + 10));
      node.labelAnchor = dx >= 0 ? "start" : "end";
      nodes.push(node);
      edges.push({
        fromId: hub.id,
        toId: node.id,
        kind: "network",
        color: network.color,
        x1: hub.x,
        y1: hub.y,
        x2: node.x,
        y2: node.y,
        opacity: 0.72,
        shaded: false,
      });
    });
  });

  return { nodes, edges, viewBox: viewBoxFor(nodes), networks: listed };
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
    personId: person.id,
    networkId: null,
    networkName: null,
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

function clusterNode(input: {
  id: string;
  personId: string | null;
  name: string;
  email: string;
  linkedin_url: string | null;
  industry: string | null;
  title: string | null;
  role: "hub" | "member";
  color: string;
  networkId: string;
  networkName: string;
  summary: string;
  x: number;
  y: number;
  radius: number;
}): LaidOutNode {
  return {
    id: input.id,
    personId: input.personId,
    name: input.name,
    email: input.email,
    linkedin_url: input.linkedin_url,
    industry: input.industry,
    title: input.title,
    role: input.role,
    linkKind: "confirmed",
    color: input.color,
    eventName: null,
    eventId: null,
    closeFriend: false,
    private: false,
    networkId: input.networkId,
    networkName: input.networkName,
    summary: input.summary,
    x: input.x,
    y: input.y,
    z: 0.2,
    scale: 1,
    radius: input.radius,
    labelX: input.x,
    labelY: input.y,
    labelAnchor: "middle",
  };
}

function viewBoxFor(nodes: LaidOutNode[]): string {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of nodes) {
    const labelWidth = Math.max(48, node.name.length * 6.6);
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
    maxY = Math.max(maxY, node.y + node.radius, node.labelY + 8);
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
