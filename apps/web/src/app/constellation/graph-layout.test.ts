import { describe, expect, it } from "vitest";
import { layoutGraph, layoutUniverse } from "./graph-layout";
import type { PublicGraph } from "./graph-types";
const graph: PublicGraph = {
  nodes: [
    { slug: "alpha", title: "공개 글", summary: null },
    { slug: "beta", title: "다음 글", summary: null },
  ],
  edges: [{ source: "alpha", target: "beta", kind: "RELATED" }],
  page: 0,
  size: 200,
  totalElements: 2,
  totalPages: 1,
};
describe("public graph layout", () => {
  it("does not invent nodes for stale edges and handles empty or isolated pages", () => {
    expect(layoutGraph({ ...graph, nodes: [], edges: [] })).toEqual([]);
    const positions = layoutGraph({
      ...graph,
      edges: [...graph.edges, { source: "hidden", target: "beta", kind: "RELATED" }],
    });
    expect(positions).toHaveLength(2);
    expect(positions.every((p) => Object.values(p).every(Number.isFinite))).toBe(true);
    expect(layoutGraph({ ...graph, edges: [] })).not.toEqual(layoutGraph(graph));
  });
  it("reuses only coordinates and protects the cache from caller mutation", () => {
    const first = layoutGraph(graph),
      expected = first.map((p) => ({ ...p }));
    first[0].x = 9000;
    expect(
      layoutGraph({
        ...graph,
        nodes: graph.nodes.map((n) => ({ ...n, title: "Changed public title" })),
      })
    ).toEqual(expected);
  });
  it("rejects snapshots above the per-view budget", () => {
    expect(() =>
      layoutGraph({
        ...graph,
        nodes: Array.from({ length: 251 }, (_, i) => ({
          title: "Note",
          slug: `note-${i}`,
          summary: null,
        })),
      })
    ).toThrow("budget");
  });
});

it("keeps two dense neighborhoods apart despite a shared bridge", () => {
  const nodes = Array.from({ length: 12 }, (_, i) => ({
    slug: `star-${i.toString().padStart(2, "0")}`,
    title: "글",
    summary: null,
  }));
  const edges: PublicGraph["edges"] = [];
  for (const start of [0, 6])
    for (let a = start; a < start + 6; a++)
      for (let b = a + 1; b < start + 6; b++)
        edges.push({ source: nodes[a].slug, target: nodes[b].slug, kind: "RELATED" });
  edges.push({ source: nodes[5].slug, target: nodes[6].slug, kind: "RELATED" });
  const p = layoutGraph({ ...graph, nodes, edges, totalElements: 12 });
  const distance = (a: number, b: number) =>
    Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y, p[a].z - p[b].z);
  const local = distance(0, 1) + distance(6, 7);
  expect(distance(0, 11)).toBeGreaterThan(local);
  expect(edges).toHaveLength(31); // Layout never adds decorative relationships.
});

it("keeps coordinate and neighborhood caches free of caller mutations and retains every real star", () => {
  const first = layoutUniverse(graph),
    expected = structuredClone(first);
  first.groups[0].push(777);
  first.positions[0].x = 9999;
  expect(layoutUniverse(graph)).toEqual(expected);
  expect(expected.groups.flat().sort()).toEqual([0, 1]);
  expect(expected.positions.every((p) => Object.values(p).every(Number.isFinite))).toBe(true);
});

it("keeps a full isolated view bounded and reconstructs the same layout after cache eviction", () => {
  const nodes = Array.from({ length: 200 }, (_, i) => ({
    slug: `isolated-${i}`,
    title: "공개 글",
    summary: null,
  }));
  const full = { ...graph, nodes, edges: [], totalElements: 200 };
  const expected = layoutUniverse(full);
  expect(expected.positions).toHaveLength(200);
  expect(new Set(expected.groups.flat()).size).toBe(200);
  expect(
    expected.positions.every((p) =>
      Object.values(p).every((v) => Number.isFinite(v) && Math.abs(v) < 400)
    )
  ).toBe(true);
  for (let i = 0; i < 17; i++)
    layoutUniverse({
      ...graph,
      nodes: [{ slug: `evict-${i}`, title: "글", summary: null }],
      edges: [],
    });
  expect(layoutUniverse(full)).toEqual(expected);
});
