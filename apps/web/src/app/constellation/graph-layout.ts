import { createHash } from "node:crypto";
import type { Point3D, PublicGraph } from "./graph-types";

// Cache coordinates only: never titles, summaries, slugs or publication eligibility.
type UniverseLayout = { positions: Point3D[]; groups: number[][] };
const coordinates = new Map<string, UniverseLayout>();
const MAX_LAYOUTS = 16;

function hash(value: string) {
  let result = 2166136261;
  for (const character of value) result = Math.imul(result ^ character.charCodeAt(0), 16777619);
  return result >>> 0;
}

export function layoutUniverse(graph: PublicGraph): UniverseLayout {
  if (graph.nodes.length > 250) throw new Error("Graph exceeds the public projection budget");
  const key = createHash("sha256")
    .update(JSON.stringify([graph.nodes.map((n) => n.slug), graph.edges]))
    .digest("hex");
  const cached = coordinates.get(key);
  if (cached)
    return {
      positions: cached.positions.map((p) => ({ ...p })),
      groups: cached.groups.map((g) => [...g]),
    };
  const index = new Map(graph.nodes.map((node, i) => [node.slug, i]));
  const edges = graph.edges.flatMap((edge) => {
    const a = index.get(edge.source),
      b = index.get(edge.target);
    return a !== undefined && b !== undefined && a !== b ? [[a, b]] : [];
  });
  // Spatial communities come only from approved edges, never title keywords or tags.
  // Greedy modularity keeps dense neighborhoods together even when a bridge joins them.
  const adjacency = graph.nodes.map(() => new Set<number>());
  for (const [a, b] of edges) {
    adjacency[a].add(b);
    adjacency[b].add(a);
  }
  const groups = graph.nodes.map((_, i) => new Set([i]));
  const degree = adjacency.map((neighbors) => neighbors.size);
  const twiceEdges = Math.max(
    1,
    degree.reduce((sum, value) => sum + value, 0)
  );
  while (true) {
    let best = 0,
      pair: [number, number] | undefined;
    for (let a = 0; a < groups.length; a++)
      for (let b = a + 1; b < groups.length; b++) {
        if (!groups[a].size || !groups[b].size) continue;
        let between = 0,
          da = 0,
          db = 0;
        for (const i of groups[a]) {
          da += degree[i];
          for (const j of groups[b]) if (adjacency[i].has(j)) between++;
        }
        if (!between) continue;
        for (const j of groups[b]) db += degree[j];
        const gain = between - (da * db) / twiceEdges;
        if (gain > best + 1e-9) {
          best = gain;
          pair = [a, b];
        }
      }
    if (!pair) break;
    for (const i of groups[pair[1]]) groups[pair[0]].add(i);
    groups[pair[1]].clear();
  }
  const communities = groups
    .filter((group) => group.size)
    .sort((a, b) => {
      const name = (group: Set<number>) => [...group].map((i) => graph.nodes[i].slug).sort()[0];
      return name(a).localeCompare(name(b));
    });
  const anchors = graph.nodes.map(() => ({ x: 0, y: 0, z: 0 }));
  const spacing = graph.nodes.map(() => 55);
  const shapes = graph.nodes.map(() => ({ width: 40, height: 25, depth: 20, tilt: 0, bend: 0 }));
  const placed: Point3D[] = [];
  communities.forEach((group) => {
    let seed = hash(
      [...group]
        .map((i) => graph.nodes[i].slug)
        .sort()
        .join("|")
    );
    const random = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) / 4294967296;
    };
    // Rejection sampling leaves unequal gaps; no evenly spaced angles or rings.
    let anchor = { x: 0, y: 0, z: 0 },
      best = -Infinity;
    const separation = communities.length < 4 ? 155 : 83;
    for (let attempt = 0; attempt < 64; attempt++) {
      const candidate = {
        x: (random() - 0.5) * 390,
        y: (random() - 0.5) * 205,
        z: (random() - 0.5) * 125,
      };
      const gap = Math.min(
        Infinity,
        ...placed.map((p) =>
          Math.hypot(p.x - candidate.x, p.y - candidate.y, (p.z - candidate.z) * 0.4)
        )
      );
      if (gap > best) {
        best = gap;
        anchor = candidate;
      }
      if (gap >= separation) break;
    }
    placed.push(anchor);
    const size = 0.7 + random() * 0.85;
    const shape = {
      width: (25 + random() * 44) * size,
      height: (12 + random() * 27) * size,
      depth: 10 + random() * 30,
      tilt: random() * Math.PI,
      bend: (random() - 0.5) * 42,
    };
    for (const i of group) {
      anchors[i] = anchor;
      shapes[i] = shape;
      spacing[i] = 30 + size * 23;
    }
  });
  const rest = graph.nodes.map((node, i) => {
    const random = (suffix: string) => hash(node.slug + suffix) / 4294967296;
    const angle = random("/angle") * Math.PI * 2,
      radius = Math.pow(random("/radius"), 0.7);
    const shape = shapes[i],
      x = Math.cos(angle) * radius * shape.width;
    const y = Math.sin(angle) * radius * shape.height + shape.bend * (radius * radius - 0.4);
    return {
      x: anchors[i].x + x * Math.cos(shape.tilt) - y * Math.sin(shape.tilt),
      y: anchors[i].y + x * Math.sin(shape.tilt) + y * Math.cos(shape.tilt),
      z: anchors[i].z + (random("/depth") - 0.5) * shape.depth,
    };
  });
  const points = rest.map((p) => ({ ...p }));
  const velocity = points.map(() => ({ x: 0, y: 0, z: 0 }));
  // Bounded exact relaxation is cheaper than octree construction at this scale.
  for (let step = 0; step < 90; step++) {
    const forces = points.map((p, i) => ({
      x: (rest[i].x - p.x) * 0.065,
      y: (rest[i].y - p.y) * 0.065,
      z: (rest[i].z - p.z) * 0.065,
    }));
    for (let a = 0; a < points.length; a++)
      for (let b = a + 1; b < points.length; b++) {
        const dx = points[a].x - points[b].x,
          dy = points[a].y - points[b].y,
          dz = points[a].z - points[b].z;
        const distance2 = dx * dx + dy * dy + dz * dz + 36;
        const strength = 3200 / (distance2 * Math.sqrt(distance2));
        forces[a].x += dx * strength;
        forces[a].y += dy * strength;
        forces[a].z += dz * strength;
        forces[b].x -= dx * strength;
        forces[b].y -= dy * strength;
        forces[b].z -= dz * strength;
      }
    for (const [a, b] of edges) {
      const dx = points[b].x - points[a].x,
        dy = points[b].y - points[a].y,
        dz = points[b].z - points[a].z;
      const distance = Math.hypot(dx, dy, dz) || 1;
      const sameGroup =
        anchors[a] === anchors[b] ||
        (anchors[a].x === anchors[b].x && anchors[a].y === anchors[b].y);
      const strength =
        ((distance - (spacing[a] + spacing[b]) / 2) * (sameGroup ? 0.016 : 0.0015)) / distance;
      forces[a].x += dx * strength;
      forces[a].y += dy * strength;
      forces[a].z += dz * strength;
      forces[b].x -= dx * strength;
      forces[b].y -= dy * strength;
      forces[b].z -= dz * strength;
    }
    points.forEach((point, i) => {
      for (const axis of ["x", "y", "z"] as const) {
        velocity[i][axis] = (velocity[i][axis] + forces[i][axis]) * 0.7;
        point[axis] += velocity[i][axis];
      }
    });
  }
  const xScale = 230 / Math.max(230, ...points.map((p) => Math.abs(p.x)));
  const yScale = 140 / Math.max(140, ...points.map((p) => Math.abs(p.y)));
  // Author the dispersed plane in the initial camera view, then invert its rotation.
  const result = points.map((p) => {
    const x = p.x * xScale,
      y = p.y * yScale;
    const py = y * Math.cos(-0.25) + p.z * Math.sin(-0.25);
    const z = -y * Math.sin(-0.25) + p.z * Math.cos(-0.25);
    return {
      x: x * Math.cos(0.65) - z * Math.sin(0.65),
      y: py,
      z: x * Math.sin(0.65) + z * Math.cos(0.65),
    };
  });
  if (coordinates.size >= MAX_LAYOUTS) coordinates.delete(coordinates.keys().next().value!);
  const layout = { positions: result, groups: communities.map((g) => [...g]) };
  coordinates.set(key, layout);
  return { positions: result.map((p) => ({ ...p })), groups: layout.groups.map((g) => [...g]) };
}

export function layoutGraph(graph: PublicGraph): Point3D[] {
  return layoutUniverse(graph).positions;
}
