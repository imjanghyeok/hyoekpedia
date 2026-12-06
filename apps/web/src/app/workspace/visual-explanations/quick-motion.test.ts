import { describe, expect, it } from "vitest";
import { quickMotion } from "./quick-motion";
import { createStarterProject } from "./visual-project-types";

describe("quick effects on selected canvas objects", () => {
  it("does not guess a target or mutate an unavailable selection", () => {
    const scene = createStarterProject().scenes[0];
    expect(quickMotion(scene, "FORWARD")).toBe(scene);
    expect(quickMotion(scene, "PULSE", scene.connections[0].id)).toBe(scene);
    expect(quickMotion(scene, "FORWARD", scene.elements[0].id)).toBe(scene);
  });
  it("appends a round trip only to the selected authored connection", () => {
    const scene = createStarterProject().scenes[0];
    const next = quickMotion(scene, "ROUND_TRIP", scene.connections[1].id);
    expect(next.animations.map((cue) => [cue.targetId, cue.direction, cue.startMillis])).toEqual([
      [scene.connections[1].id, "FORWARD", 0],
      [scene.connections[1].id, "REVERSE", 1000],
    ]);
    const arrival = quickMotion(next, "ARRIVAL", scene.connections[0].id);
    expect(arrival.animations.at(-1)).toMatchObject({
      targetId: scene.connections[0].toElementId,
      property: "HIGHLIGHT",
      startMillis: 3000,
    });
    expect(scene.animations).toEqual([]);
  });
  it("repeats selected effects and refuses timing/cue overflow as a whole", () => {
    const scene = createStarterProject().scenes[0];
    const pulse = quickMotion(scene, "PULSE", scene.elements[0].id);
    expect(pulse.animations[0]).toMatchObject({ repeatCount: 3, property: "HIGHLIGHT" });
    const full = {
      ...scene,
      animations: [{ ...pulse.animations[0], startMillis: 59000, repeatCount: 1 }],
    };
    expect(quickMotion(full, "ROUND_TRIP", scene.connections[0].id)).toBe(full);
    const tooLong = { ...scene, durationMillis: 60001 };
    expect(quickMotion(tooLong, "PULSE", scene.elements[0].id)).toBe(tooLong);
    const maxCues = {
      ...scene,
      animations: Array.from({ length: 100 }, (_, i) => ({
        ...pulse.animations[0],
        id: `cue${i}`,
      })),
    };
    expect(quickMotion(maxCues, "PULSE", scene.elements[0].id)).toBe(maxCues);
  });
});
