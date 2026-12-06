import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { VisualLabel } from "./technical-symbols";
import type { VisualElement } from "./visual-project-types";

it("keeps Korean and Latin words intact while fitting semantic labels", () => {
  const element: VisualElement = {
    id: "label",
    type: "SEMANTIC_NODE",
    content: "WebSocket\u00a0애플리케이션 준비 상태",
    x: 100,
    y: 200,
    width: 200,
    height: 240,
    layer: 0,
    locked: false,
    hidden: false,
  };
  const html = renderToStaticMarkup(
    <svg>
      <VisualLabel element={element} centered />
    </svg>
  );
  const lines = [...html.matchAll(/<tspan[^>]*>([^<]*)<\/tspan>/g)].map((match) => match[1]);
  expect(lines.join("")).toBe(element.content);
  expect(lines.some((line) => line.includes("WebSocket"))).toBe(true);
  expect(lines.some((line) => line.includes("애플리케이션"))).toBe(true);
  expect(lines.every((line) => !line.endsWith("애플리케"))).toBe(true);
});

it("does not underestimate a run of equals signs", () => {
  const element: VisualElement = {
    id: "label",
    type: "SEMANTIC_NODE",
    content: "=".repeat(32),
    x: 100,
    y: 200,
    width: 260,
    height: 240,
    layer: 0,
    locked: false,
    hidden: false,
  };
  expect(
    renderToStaticMarkup(
      <svg>
        <VisualLabel element={element} />
      </svg>
    )
  ).toContain('font-size="10"');
});
