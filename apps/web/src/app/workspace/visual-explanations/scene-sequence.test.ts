import { expect, it } from "vitest";
import { duplicateScene, moveScene } from "./scene-sequence";
import { createStarterProject } from "./visual-project-types";
it("duplicates stages without reusing identities or references and preserves locks/hidden state", () => {
  const first = createStarterProject().scenes[0];
  first.elements[0].locked = true;
  first.elements[1].hidden = true;
  first.animations.push({
    id: "motion",
    targetType: "CONNECTION",
    targetId: first.connections[0].id,
    property: "CONNECTION_PROGRESS",
    startMillis: 0,
    durationMillis: 1000,
    motionVersion: 1,
  });
  const original = JSON.stringify(first);
  const second = duplicateScene(first, [first]);
  const third = duplicateScene(first, [first, second]);
  expect(JSON.stringify(first)).toBe(original);
  expect(second.id).not.toBe(third.id);
  expect(second.elements[0].locked).toBe(true);
  expect(second.elements[1].hidden).toBe(true);
  expect(second.connections[0].fromElementId).toBe(second.elements[0].id);
  expect(second.connections[0].toElementId).toBe(second.elements[1].id);
  expect(second.animations[0].targetId).toBe(second.connections[0].id);
  expect(
    new Set(
      [first, second, third].flatMap((s) => [
        s.id,
        ...s.elements.map((e) => e.id),
        ...s.connections.map((e) => e.id),
        ...s.animations.map((e) => e.id),
      ])
    ).size
  ).toBe(24);
});
it("reorders only complete stages, with stable objects and no change at list boundaries", () => {
  const first = createStarterProject().scenes[0];
  const second = duplicateScene(first, [first]);
  const scenes = [first, second];
  expect(moveScene(scenes, first.id, -1)).toBe(scenes);
  expect(moveScene(scenes, "missing", 1)).toBe(scenes);
  expect(moveScene(scenes, first.id, 1)).toEqual([second, first]);
  expect(scenes).toEqual([first, second]);
});
