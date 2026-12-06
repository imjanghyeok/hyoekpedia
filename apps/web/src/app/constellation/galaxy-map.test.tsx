import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GalaxyMap, galaxyTree } from "./galaxy-map";
import type { GalaxySky } from "./graph-types";
const sky: GalaxySky = {
  nodes: [],
  edges: [],
  selectedGalaxy: null,
  totalElements: 331,
  selectionMissing: false,
  crossings: [],
  galaxies: [
    { root: "a", title: "첫 원점", count: 165 },
    { root: "b", title: "다음 원점", count: 165 },
    { root: "c", title: "독립 글", count: 1 },
  ],
  routes: [{ source: "a", target: "b", connections: 1 }],
};
it("puts native galaxy links inside space and distinguishes navigation from article edges", () => {
  const html = renderToStaticMarkup(<GalaxyMap sky={sky} />);
  expect(html).toContain('href="/main?galaxy=a"');
  expect(html).toContain('aria-label="첫 원점 은하 · 165개의 글"');
  expect((html.match(/<a /g) || []).length).toBe(3);
  expect(html).not.toMatch(/data-star|data-knowledge-edges|<input|<select|<form/);
  expect(html).toContain("점선은 은하 사이의 탐색");
});
it("keeps a tree from actual cross-links and attaches isolated galaxies to the sky navigation root", () => {
  const points = galaxyTree(sky);
  expect(points.find((p) => p.root === "b")?.parent).toBe("a");
  expect(points.find((p) => p.root === "c")?.parent).toBe(null);
  expect(points).toEqual(galaxyTree(sky));
});
