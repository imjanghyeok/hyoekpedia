import { expect, it } from "vitest";
import { diagramKinds, diagramPreset, type DiagramKind } from "./diagram-presets";
it.each(Object.keys(diagramKinds) as DiagramKind[])(
  "%s is an editable diagram with bounded geometry and real endpoint references",
  (kind) => {
    const scene = diagramPreset(kind);
    const ids = new Set(scene.elements.map((e) => e.id));
    expect(ids.size).toBe(scene.elements.length);
    expect(scene.connections.length).toBeGreaterThan(0);
    for (const e of scene.elements) {
      expect(e.locked).toBe(false);
      expect(e.hidden).toBe(false);
      expect(e.x).toBeGreaterThanOrEqual(0);
      expect(e.y).toBeGreaterThanOrEqual(0);
      expect(e.x + e.width).toBeLessThanOrEqual(scene.width);
      expect(e.y + e.height).toBeLessThanOrEqual(scene.height);
    }
    for (const e of scene.connections) {
      expect(ids.has(e.fromElementId)).toBe(true);
      expect(ids.has(e.toElementId)).toBe(true);
    }
  }
);
