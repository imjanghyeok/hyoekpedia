import { describe, expect, it } from "vitest";
import { canAddSequenceMotion, sequentialMotionPreset } from "./scene-motion";
import { createStarterProject } from "./visual-project-types";
describe("generic ordered canvas flow", () => {
  it("travels each authored connection forward and highlights each destination without injecting a response", () => {
    const scene = createStarterProject().scenes[0];
    const next = sequentialMotionPreset(scene);
    expect(next.animations.filter((cue) => cue.targetType === "CONNECTION")).toMatchObject([
      { targetId: "browser-to-dns", direction: "FORWARD", startMillis: 0 },
      { targetId: "dns-to-server", direction: "FORWARD", startMillis: 1600 },
    ]);
    expect(
      next.animations.filter((cue) => cue.property === "HIGHLIGHT").map((cue) => cue.targetId)
    ).toEqual(["dns", "server"]);
    expect(scene.animations).toEqual([]);
    expect(next.connections).toBe(scene.connections);
  });
  it.each([60001, 120000])(
    "leaves a legacy %ims scene unchanged instead of producing unsavable motion",
    (durationMillis) => {
      const scene = { ...createStarterProject().scenes[0], durationMillis };
      expect(canAddSequenceMotion(scene)).toBe(false);
      expect(sequentialMotionPreset(scene)).toBe(scene);
    }
  );
  it("does not silently exceed the existing motion timing and resource bounds", () => {
    const scene = createStarterProject().scenes[0];
    const full = {
      ...scene,
      animations: [
        {
          id: "late",
          targetType: "ELEMENT" as const,
          targetId: "browser",
          property: "HIGHLIGHT" as const,
          startMillis: 59000,
          durationMillis: 1000,
          motionVersion: 1 as const,
        },
      ],
    };
    expect(canAddSequenceMotion(full)).toBe(false);
    expect(sequentialMotionPreset(full)).toBe(full);
  });
});
