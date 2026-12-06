export type IntroNode<T> = T & {
  real: boolean;
  degree: number;
  dotted: IntroNode<T>[];
};

/**
 * A confirmed connection stays on the path it was reached through.
 * Someone already tied to an earlier connection is not promoted to a
 * direct line. Only a real connection opens the next step.
 */
export function arrangeIntroduction<T extends { id: string }>(
  directs: readonly T[],
  linked: ReadonlySet<string>,
  publicNeighbors: ReadonlyMap<string, readonly T[]>,
): IntroNode<T>[] {
  const anchors: IntroNode<T>[] = [];
  const placed = new Set<string>();

  for (const person of directs) {
    const through = earliestThrough(anchors, person.id, linked);
    if (through) {
      const node: IntroNode<T> = { ...person, real: true, degree: through.degree + 1, dotted: [] };
      through.dotted.push(node);
      placed.add(person.id);
      continue;
    }
    const node: IntroNode<T> = { ...person, real: true, degree: 1, dotted: [] };
    anchors.push(node);
    placed.add(person.id);
  }

  for (const anchor of anchors) openNext(anchor, placed, publicNeighbors);
  return anchors;
}

function earliestThrough<T extends { id: string }>(
  nodes: readonly IntroNode<T>[],
  personId: string,
  linked: ReadonlySet<string>,
): IntroNode<T> | null {
  for (const node of nodes) {
    if (linked.has(pairKey(node.id, personId))) return node;
    const nested = earliestThrough(node.dotted, personId, linked);
    if (nested) return nested;
  }
  return null;
}

export function findIntroNode<T extends { id: string }>(
  nodes: readonly IntroNode<T>[],
  id: string,
): IntroNode<T> | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    const nested = findIntroNode(node.dotted, id);
    if (nested) return nested;
  }
  return null;
}

export function pairKey(left: string, right: string): string {
  return left < right ? `${left}|${right}` : `${right}|${left}`;
}

function openNext<T extends { id: string }>(
  node: IntroNode<T>,
  placed: Set<string>,
  publicNeighbors: ReadonlyMap<string, readonly T[]>,
): void {
  if (!node.real) return;
  const realChildren = node.dotted.filter((child) => child.real);
  const next = (publicNeighbors.get(node.id) ?? []).filter((person) => !placed.has(person.id)).slice(0, 5);
  for (const person of next) {
    const child: IntroNode<T> = { ...person, real: false, degree: node.degree + 1, dotted: [] };
    node.dotted.push(child);
    placed.add(person.id);
  }
  for (const child of realChildren) openNext(child, placed, publicNeighbors);
}
