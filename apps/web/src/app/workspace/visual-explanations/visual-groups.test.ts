import { describe, expect, it } from "vitest";
import { createStarterProject } from "./visual-project-types";
import {
  elementLocked,
  groupBounds,
  groupsWithoutElement,
  moveGroup,
  relationshipBounds,
  visibleElements,
} from "./visual-groups";
import { duplicateScene } from "./scene-sequence";
import { sceneMotion } from "./scene-motion";
function fixture() {
  const scene = createStarterProject().scenes[0];
  scene.groups = [
    {
      id: "group",
      label: "Boundary",
      elementIds: ["browser", "dns"],
      locked: false,
      hidden: false,
    },
  ];
  return scene;
}
describe("diagram group invariants", () => {
  it("moves members with one bounded delta and immutable gesture origins", () => {
    const scene = fixture();
    const original = JSON.stringify(scene);
    const moved = moveGroup(scene, "group", -1000, 2000);
    expect(moved.elements[0].x).toBe(0);
    expect(moved.elements[1].x - moved.elements[0].x).toBe(345);
    expect(moved.elements[0].y + moved.elements[0].height).toBe(1920);
    expect(moved.elements[2]).toBe(scene.elements[2]);
    const origins = Object.fromEntries(scene.elements.map((e) => [e.id, { x: e.x, y: e.y }]));
    const dragged = moveGroup(moveGroup(scene, "group", 20, 20), "group", 40, 40, origins);
    expect(dragged.elements[0].x).toBe(120);
    expect(JSON.stringify(scene)).toBe(original);
    expect(moveGroup(scene, "group", NaN, 10)).toBe(scene);
  });
  it("honors either group or individual locks", () => {
    const scene = fixture();
    scene.groups![0].locked = true;
    expect(elementLocked(scene, scene.elements[0])).toBe(true);
    expect(moveGroup(scene, "group", 20, 20)).toBe(scene);
    scene.groups![0].locked = false;
    scene.elements[1].locked = true;
    expect(moveGroup(scene, "group", 20, 20)).toBe(scene);
  });
  it("conceals members and attached motion without deleting the private source", () => {
    const scene = fixture();
    scene.groups![0].hidden = true;
    scene.animations = [
      {
        id: "cue",
        targetType: "ELEMENT",
        targetId: "browser",
        property: "HIGHLIGHT",
        startMillis: 0,
        durationMillis: 1000,
        motionVersion: 1,
      },
      {
        id: "edge-cue",
        targetType: "CONNECTION",
        targetId: scene.connections[0].id,
        property: "CONNECTION_PROGRESS",
        startMillis: 0,
        durationMillis: 1000,
        motionVersion: 1,
      },
    ];
    expect(visibleElements(scene).map((e) => e.id)).toEqual(["server", "caption"]);
    expect(groupBounds(scene, scene.groups![0])).toBeNull();
    expect(sceneMotion(scene)).toBeNull();
    expect(scene.elements).toHaveLength(4);
  });
  it("remaps groups on duplicate and removes only empty groups after deletion", () => {
    const scene = fixture();
    const copy = duplicateScene(scene, [scene]);
    expect(copy.groups![0].id).not.toBe(scene.groups![0].id);
    expect(copy.groups![0].elementIds).toEqual(copy.elements.slice(0, 2).map((e) => e.id));
    expect(groupsWithoutElement(scene, "browser")[0].elementIds).toEqual(["dns"]);
    scene.groups![0].elementIds = ["browser"];
    expect(groupsWithoutElement(scene, "browser")).toEqual([]);
  });
  it("matches server boundary and directed relationship label coordinates", () => {
    const scene = fixture();
    expect(groupBounds(scene, scene.groups![0])).toEqual({
      x: 56,
      y: 198,
      width: 623,
      height: 216,
    });
    expect(relationshipBounds({ x1: 304, y1: 370, x2: 732, y2: 370 })).toEqual({
      x: 398,
      y: 286,
      width: 240,
      height: 72,
    });
    expect(relationshipBounds({ x1: 732, y1: 370, x2: 304, y2: 370 })).toEqual({
      x: 398,
      y: 382,
      width: 240,
      height: 72,
    });
  });
});
