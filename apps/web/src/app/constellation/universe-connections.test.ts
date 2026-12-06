import { expect, it } from "vitest";
import { universeConnections } from "./universe-connections";
import type { GraphScene } from "./graph-types";

it("shows a sparse subset of real relationships, preserving bridges and isolated stars", () => {
  const scene: Pick<GraphScene, "positions" | "edges" | "groups"> = {
    positions: Array.from({ length: 7 }, (_, i) => ({ x: i * 30, y: 0, z: i })),
    groups: [[0, 1, 2], [3, 4, 5], [6]],
    edges: [
      { a: 0, b: 1, kind: "RELATED" },
      { a: 1, b: 2, kind: "RELATED" },
      { a: 2, b: 0, kind: "RELATED" },
      { a: 3, b: 4, kind: "RELATED" },
      { a: 4, b: 5, kind: "RELATED" },
      { a: 5, b: 3, kind: "RELATED" },
      { a: 2, b: 3, kind: "PREREQUISITE" },
    ],
  };
  const before = structuredClone(scene),
    result = universeConnections(scene);
  expect(result.backbone.size).toBe(5);
  expect(result.backbone.has(6)).toBe(true);
  for (const i of result.backbone) expect(scene.edges[i]).toBeDefined();
  expect(scene).toEqual(before);
  expect(universeConnections({ positions: [], edges: [], groups: [] }).backbone.size).toEqual(0);
});
