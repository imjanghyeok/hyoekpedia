import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  effectNames,
  effectStarter,
  effectProgress,
  cloneEffect,
  type EffectKind,
} from "./effect-types";
import { contour, effectFrame } from "./effect-math";
import { effectProblem, changeEffect, parseEffectNumber } from "./effect-input";
import { EffectControls } from "./effect-viewer";
import { EffectFrame } from "./effect-frame";
import { sceneMotion } from "../../app/workspace/visual-explanations/scene-motion";
import { duplicateScene } from "../../app/workspace/visual-explanations/scene-sequence";
import { createBlankProject } from "../../app/workspace/visual-explanations/visual-project-types";

it("validates all effect starters and retains finite frames at intermediate and endpoint times", () => {
  for (const kind of Object.keys(effectNames) as EffectKind[]) {
    const item = effectStarter(kind, "PRIVATE_ID");
    expect(effectProblem(item, 8000)).toBeNull();
    for (const t of [0, 1, 4000, 7999, 8000]) {
      const frame = effectFrame(item, effectProgress(item, t));
      for (const primitive of frame.primitives)
        for (const point of primitive.points) {
          expect(Number.isFinite(point.x)).toBe(true);
          expect(Number.isFinite(point.y)).toBe(true);
        }
    }
  }
});
it("uses geometric circle radii even in wide boxes and actual piecewise timeline interpolation", () => {
  for (const p of contour("CIRCLE", 200, 100, 150, 50))
    expect(Math.hypot(p.x - 200, p.y - 100)).toBeCloseTo(50, 10);
  const item = effectStarter("PATH_DRAW", "id");
  item.keyframes = [
    { timeMillis: 0, progress: 0.2 },
    { timeMillis: 2000, progress: 0.8 },
    { timeMillis: 8000, progress: 0.4 },
  ];
  expect(effectProgress(item, 1000)).toBeCloseTo(0.5);
  expect(effectProgress(item, 5000)).toBeCloseTo(0.6);
  expect(effectProgress({ ...item, interpolation: "STEP" }, 1999)).toBe(0.2);
  expect(effectProgress({ ...item, interpolation: "STEP" }, 2000)).toBe(0.8);
});
it("rejects incomplete numbers and geometry while keeping original immutable source and safe paths", () => {
  const field = { path: "x", label: "x", min: 0, max: 1 };
  for (const text of ["", "-", "NaN", "Infinity", "1.1", "0x1", "1,2", "1e"])
    expect(parseEffectNumber(text, field)).toBeNull();
  expect(parseEffectNumber(".25", field)).toBe(0.25);
  expect(parseEffectNumber("1.2", { ...field, max: 10, integer: true })).toBeNull();
  const original = effectStarter("SCENE_3D", "id");
  const copy = changeEffect(original, "space.objects.0.position.x", 40);
  expect(original.space!.objects[0].position.x).toBe(0);
  expect(copy.space!.objects[0].position.x).toBe(40);
  expect(effectProblem(changeEffect(original, "space.from.zoom", 3), 8000)).toBeTruthy();
  expect(() => changeEffect(original, "__proto__.polluted", true)).toThrow();
  const path = effectStarter("PATH_DRAW", "p");
  path.keyframes[1].timeMillis = 0;
  expect(effectProblem(path, 8000)).toBeTruthy();
});
it("duplicates nested 3D objects and fresh identities; public motion excludes hidden and editor-only fields", () => {
  const scene = createBlankProject().scenes[0];
  const visible = effectStarter("SCENE_3D", "PRIVATE_VISIBLE");
  scene.effects = [
    visible,
    { ...effectStarter("TERMINAL", "PRIVATE_HIDDEN"), hidden: true, title: "SECRET_TEXT" },
  ];
  scene.playbackDrive = "SCROLL";
  const copy = duplicateScene(scene, [scene]);
  expect(copy.effects![0].id).not.toBe(visible.id);
  copy.effects![0].space!.objects[0].position.x = 70;
  expect(visible.space!.objects[0].position.x).toBe(0);
  const separate = cloneEffect(visible, "other");
  separate.space!.objects[0].label = "new";
  expect(visible.space!.objects[0].label).not.toBe("new");
  const motion = sceneMotion(scene)!;
  expect(motion.playbackDrive).toBe("SCROLL");
  expect(motion.effects).toHaveLength(1);
  expect(JSON.stringify(motion)).not.toMatch(/PRIVATE_|SECRET_TEXT|"locked"|"hidden"/);
});
it("SSR retains all plain code and data without executing author text or exposing dead reader controls", () => {
  const item = effectStarter("TERMINAL", "id");
  item.lines = { text: ["<script>alert(1)</script>", "fetch('private')"] };
  const html = renderToStaticMarkup(
    <EffectControls
      effects={[item]}
      time={8000}
      states={{}}
      onChange={() => {}}
      interactive={false}
    />
  );
  expect(html).toContain("&lt;script&gt;");
  expect(html).toContain("fetch");
  expect(html).not.toContain("<script>");
  expect(html).not.toContain("<input");
  const space = effectStarter("SCENE_3D", "s");
  const image = renderToStaticMarkup(
    <svg>
      <EffectFrame effect={space} progress={0.5} />
    </svg>
  );
  expect(image).toContain('fill="#0b1220"');
  expect(image).not.toMatch(/foreignObject|<script/);
});
it("keeps parallax text baseline far enough below the content clip to retain glyph ascenders", () => {
  const item = effectStarter("KINETIC_TEXT", "id");
  item.parallax = 0.1;
  item.typography!.items[0].from.y = 0;
  const frame = effectFrame(item, 0);
  for (const p of frame.primitives.filter((p) => p.kind === "TEXT"))
    expect(p.points[0].y - p.font).toBeGreaterThanOrEqual(88);
});
