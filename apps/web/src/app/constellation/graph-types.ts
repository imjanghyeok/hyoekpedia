export type GraphNode = { title: string; slug: string; summary: string | null };
export type GraphEdge = { source: string; target: string; kind: "RELATED" | "PREREQUISITE" };
export type PublicGraph = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  areas?: { page: number; count: number; firstPublishedOn: string; lastPublishedOn: string }[];
};
export type Point3D = { x: number; y: number; z: number };
export type GraphScene = Omit<PublicGraph, "edges"> & {
  edges: { a: number; b: number; kind: GraphEdge["kind"] }[];
  positions: Point3D[];
  groups: number[][];
};

export function projectPoint(point: Point3D, yaw = 0.65, pitch = -0.25) {
  const x = point.x * Math.cos(yaw) + point.z * Math.sin(yaw);
  const z = -point.x * Math.sin(yaw) + point.z * Math.cos(yaw);
  const y = point.y * Math.cos(pitch) - z * Math.sin(pitch);
  const depth = point.y * Math.sin(pitch) + z * Math.cos(pitch);
  const scale = 840 / (680 - depth);
  return { x: x * scale, y: y * scale, z: depth };
}

export type GalaxySky = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  galaxies: { root: string; title: string; count: number }[];
  routes: { source: string; target: string; connections: number }[];
  crossings: { source: string; galaxy: string; kind: GraphEdge["kind"] }[];
  selectedGalaxy: string | null;
  totalElements: number;
  selectionMissing: boolean;
};
