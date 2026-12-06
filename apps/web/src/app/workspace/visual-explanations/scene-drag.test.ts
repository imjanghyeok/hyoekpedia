import { describe, expect, it } from "vitest";
import { applySceneDrag, type DragState } from "./scene-drag";
import { createBlankProject, SCENE_HEIGHT, SCENE_WIDTH } from "./visual-project-types";
import { chartStarter } from "../../../components/visual-motion/chart-types";
import { simulationStarter } from "../../../components/visual-motion/simulation-types";

function drag(id: string, kind?: DragState["kind"]): DragState {
  return {
    elementId: id,
    kind,
    startX: 0,
    startY: 0,
    x: 100,
    y: 100,
    width: 220,
    height: 220,
    mode: "move",
  };
}

describe("scene-space dragging", () => {
  it("clamps a translated object without mutating the source scene", () => {
    const scene = createBlankProject().scenes[0];
    scene.elements = [
      {
        id: "circle",
        type: "CIRCLE",
        content: "객체",
        x: 100,
        y: 100,
        width: 220,
        height: 220,
        layer: 1,
        locked: false,
        hidden: false,
      },
    ];
    const moved = applySceneDrag(scene, drag("circle"), 10000, -10000);
    expect(moved.elements[0]).toMatchObject({ x: SCENE_WIDTH - 220, y: 0 });
    expect(scene.elements[0]).toMatchObject({ x: 100, y: 100 });
  });

  it("preserves the circle ratio and scene bounds while resizing near an edge", () => {
    const scene = createBlankProject().scenes[0];
    scene.elements = [
      {
        id: "circle",
        type: "CIRCLE",
        content: "객체",
        x: SCENE_WIDTH - 60,
        y: SCENE_HEIGHT - 60,
        width: 50,
        height: 50,
        layer: 1,
        locked: false,
        hidden: false,
      },
    ];
    const resized = applySceneDrag(scene, { ...drag("circle"), mode: "resize" }, 500, 1000);
    expect(resized.elements[0]).toMatchObject({ width: 60, height: 60 });
  });

  it("keeps locked charts and simulations unchanged during dragging", () => {
    const scene = createBlankProject().scenes[0];
    const chart = { ...chartStarter("LINE", "chart"), locked: true };
    const simulation = { ...simulationStarter("SORT", "simulation"), locked: true };
    scene.charts = [chart];
    scene.simulations = [simulation];
    expect(applySceneDrag(scene, drag("chart", "chart"), 100, 100).charts).toEqual([chart]);
    expect(applySceneDrag(scene, drag("simulation", "simulation"), 100, 100).simulations).toEqual([
      simulation,
    ]);
  });

  it("ignores a deleted drag target without adding an optional scene collection", () => {
    const scene = createBlankProject().scenes[0];
    expect(applySceneDrag(scene, drag("missing", "effect"), 100, 100)).toBe(scene);
  });
});
