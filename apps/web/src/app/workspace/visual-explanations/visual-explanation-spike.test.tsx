import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { VisualExplanationSpike, visualLayout } from "./visual-explanation-spike";

describe("Visual Explanation SVG spike", () => {
  it("renders a semantic 9:16 client-server scene with editable controls", () => {
    const html = renderToStaticMarkup(<VisualExplanationSpike />);
    expect(html).toContain('viewBox="0 0 1080 1920"');
    expect(html).toContain("Browser");
    expect(html).toContain("DNS Resolver");
    expect(html).toContain("Duplicate selected node");
    expect(html).toContain("Bring selected node forward");
  });

  it("keeps the deterministic layout within the 80px safe margin", () => {
    const nodes = visualLayout([
      { id: "browser", label: "Browser", x: 0, y: 0, width: 220, height: 116, layer: 8 },
    ]);
    expect(nodes[0]).toMatchObject({ x: 80, y: 230, layer: 1 });
  });
});
