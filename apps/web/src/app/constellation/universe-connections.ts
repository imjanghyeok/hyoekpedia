import type { GraphScene } from "./graph-types";

/** Presentation only: every backbone edge is an unchanged, published relationship. */
export function universeConnections(scene: Pick<GraphScene, "edges" | "positions" | "groups">) {
  const parent = scene.positions.map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const membership = scene.positions.map(() => -1);
  scene.groups.forEach((group, c) =>
    group.forEach((i) => {
      membership[i] = c;
    })
  );
  const distance = ({ a, b }: GraphScene["edges"][number]) => {
    const x = scene.positions[a],
      y = scene.positions[b];
    return Math.hypot(x.x - y.x, x.y - y.y, x.z - y.z);
  };
  const candidates = scene.edges
    .map((edge, index) => ({ ...edge, index }))
    .filter(({ a, b }) => a !== b && scene.positions[a] && scene.positions[b]);
  candidates.sort(
    (a, b) =>
      Number(membership[a.a] !== membership[a.b]) - Number(membership[b.a] !== membership[b.b]) ||
      distance(a) - distance(b) ||
      a.index - b.index
  );
  const backbone = new Set<number>();
  for (const edge of candidates) {
    const a = root(edge.a),
      b = root(edge.b);
    if (a === b) continue;
    parent[a] = b;
    backbone.add(edge.index);
  }
  return { backbone, membership };
}
