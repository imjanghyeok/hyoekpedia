import { describe, expect, it } from "vitest";
import { cueFrame, type MotionCue } from "./motion-timeline";
import { createStarterProject } from "../../app/workspace/visual-explanations/visual-project-types";
import { motionPreset, sceneMotion } from "../../app/workspace/visual-explanations/scene-motion";

const cue: MotionCue = {
  kind: "CONNECTION_PROGRESS",
  startMillis: 1000,
  durationMillis: 1000,
  repeatCount: 2,
  easing: "LINEAR",
  direction: "FORWARD",
  color: "CYAN",
  size: 12,
  x1: 10,
  y1: 20,
  x2: 110,
  y2: 220,
  width: 0,
  height: 0,
};
describe("bounded deterministic flow timeline", () => {
  it("waits, travels, repeats and stops exactly at the ending boundary", () => {
    expect(cueFrame(cue, 999)).toBeNull();
    expect(cueFrame(cue, 1500)).toMatchObject({ x: 60, y: 120 });
    expect(cueFrame(cue, 2000)).toMatchObject({ x: 10, y: 20 });
    expect(cueFrame(cue, 3000)).toBeNull();
  });
  it("reverses direction and applies smooth easing without changing endpoints", () => {
    expect(cueFrame({ ...cue, direction: "REVERSE" }, 1000)).toMatchObject({ x: 110, y: 220 });
    expect(cueFrame({ ...cue, easing: "EASE_IN_OUT" }, 1250)?.x).toBe(25.625);
    expect(cueFrame(cue, 1250)?.x).toBe(35);
  });
  it("adds editable round trips and arrival pulses without changing prior elements or motion", () => {
    const scene = createStarterProject().scenes[0];
    const preset = motionPreset(scene, false);
    expect(preset.elements).toBe(scene.elements);
    expect(preset.animations).toHaveLength(8);
    const projection = sceneMotion(preset)!;
    expect(projection.cues[0]).toMatchObject({ x1: 314, x2: 417 });
    expect(projection.cues[1]).toMatchObject({ kind: "HIGHLIGHT", startMillis: 1000, width: 230 });
    expect(projection.cues[2].direction).toBe("REVERSE");
    expect(motionPreset(preset, true).animations.slice(0, 8)).toEqual(preset.animations);
    expect(new Set(motionPreset(preset, true).animations.map((item) => item.id)).size).toBe(14);
  });
  it("omits hidden endpoints and their highlight from projection", () => {
    const scene = motionPreset(createStarterProject().scenes[0], true);
    const hidden = {
      ...scene,
      elements: scene.elements.map((item) => ({ ...item, hidden: true })),
    };
    expect(sceneMotion(hidden)).toBeNull();
    expect(JSON.stringify(sceneMotion(scene))).not.toContain("browser-to-dns");
  });
});
