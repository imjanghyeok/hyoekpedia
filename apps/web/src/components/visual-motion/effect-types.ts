export const effectNames = {
  PATH_DRAW: "선 그리기",
  MORPH: "형태 변환",
  PARTICLES: "입자 이동",
  KINETIC_TEXT: "움직이는 글자",
  TERMINAL: "터미널",
  CODE_HIGHLIGHT: "코드 줄 강조",
  BEFORE_AFTER: "변경 전후",
  SCENE_3D: "3D 구조",
  PLAYGROUND: "JavaScript 실험",
} as const;
export type EffectKind = keyof typeof effectNames;
export type EffectColor = "CYAN" | "GOLD" | "PURPLE" | "GREEN";
export type EffectShape = "RECT" | "CIRCLE" | "TRIANGLE" | "DIAMOND";
export type Point = { x: number; y: number };
export type Vector = Point & { z: number };
export type Camera = { yaw: number; pitch: number; zoom: number };
export type Particle = { from: Point; to: Point; start: number; end: number; color: EffectColor };
export type TextMove = Particle & { text: string };
export type Mark = {
  label: string;
  shape: EffectShape;
  color: EffectColor;
  position: Point;
  width: number;
  height: number;
};
export type Solid = {
  label: string;
  shape: "BOX" | "SPHERE";
  color: EffectColor;
  position: Vector;
  separation: Vector;
  width: number;
  height: number;
  depth: number;
};
export type ReviewedEffect = {
  playground?: { source: string } | null;
  kind: EffectKind;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  interpolation: "LINEAR" | "STEP";
  parallax: number;
  keyframes: { timeMillis: number; progress: number }[];
  path: { points: Point[]; color: EffectColor } | null;
  morph: { from: EffectShape; to: EffectShape; color: EffectColor } | null;
  particles: { items: Particle[] } | null;
  typography: { items: TextMove[] } | null;
  lines: { text: string[] } | null;
  compare: { before: Mark[]; after: Mark[] } | null;
  space: {
    mode: "ROTATE" | "EXPLODE" | "ISOMETRIC";
    objects: Solid[];
    from: Camera;
    to: Camera;
  } | null;
};
export type VisualEffect = ReviewedEffect & { id: string; locked: boolean; hidden: boolean };
export function effectStarter(kind: EffectKind, id: string, duration = 8000): VisualEffect {
  const mark: Mark = {
    label: "상태",
    shape: "RECT",
    color: "CYAN",
    position: { x: 0.2, y: 0.25 },
    width: 0.6,
    height: 0.5,
  };
  return {
    id,
    kind,
    playground:
      kind === "PLAYGROUND"
        ? { source: "const values = [3, 1, 2];\nconsole.log(values.sort((a, b) => a - b));" }
        : null,
    x: 40,
    y: 160,
    width: 1000,
    height: 640,
    title: effectNames[kind],
    locked: false,
    hidden: false,
    interpolation: "LINEAR",
    parallax: 0,
    keyframes: [
      { timeMillis: 0, progress: 0 },
      { timeMillis: Math.min(60000, duration), progress: 1 },
    ],
    path:
      kind === "PATH_DRAW"
        ? {
            points: [
              { x: 0.1, y: 0.6 },
              { x: 0.35, y: 0.3 },
              { x: 0.6, y: 0.6 },
              { x: 0.9, y: 0.3 },
            ],
            color: "CYAN",
          }
        : null,
    morph: kind === "MORPH" ? { from: "CIRCLE", to: "RECT", color: "PURPLE" } : null,
    particles:
      kind === "PARTICLES"
        ? {
            items: [0, 1, 2, 3].map((i) => ({
              from: { x: 0.1, y: 0.25 + i * 0.15 },
              to: { x: 0.9, y: 0.25 + i * 0.15 },
              start: i * 0.1,
              end: 0.6 + i * 0.1,
              color: "CYAN",
            })),
          }
        : null,
    typography:
      kind === "KINETIC_TEXT"
        ? {
            items: [
              {
                text: "변화",
                from: { x: 0.2, y: 0.5 },
                to: { x: 0.7, y: 0.5 },
                start: 0,
                end: 1,
                color: "GOLD",
              },
            ],
          }
        : null,
    lines: ["TERMINAL", "CODE_HIGHLIGHT"].includes(kind)
      ? {
          text:
            kind === "TERMINAL"
              ? ["$ 실행", "처리 중...", "완료"]
              : [
                  "const values = [3, 1, 2];",
                  "values.sort((a, b) => a - b);",
                  "console.log(values);",
                ],
        }
      : null,
    compare:
      kind === "BEFORE_AFTER"
        ? {
            before: [{ ...mark, label: "이전" }],
            after: [{ ...mark, label: "이후", shape: "CIRCLE", color: "GREEN" }],
          }
        : null,
    space:
      kind === "SCENE_3D"
        ? {
            mode: "ROTATE",
            from: { yaw: -35, pitch: 25, zoom: 1 },
            to: { yaw: 45, pitch: 35, zoom: 1 },
            objects: [0, 1, 2].map((i) => ({
              label: "계층 " + (i + 1),
              shape: "BOX",
              color: (["CYAN", "PURPLE", "GREEN"] as const)[i],
              position: { x: 0, y: (i - 1) * 22, z: 0 },
              separation: { x: 0, y: (i - 1) * 40, z: 0 },
              width: 40,
              height: 12,
              depth: 40,
            })),
          }
        : null,
  };
}
export function effectProgress(effect: ReviewedEffect, time: number) {
  let previous = effect.keyframes[0];
  for (const next of effect.keyframes.slice(1)) {
    if (time < next.timeMillis) {
      const t = Math.max(
        0,
        Math.min(1, (time - previous.timeMillis) / (next.timeMillis - previous.timeMillis))
      );
      return effect.interpolation === "STEP"
        ? previous.progress
        : previous.progress + (next.progress - previous.progress) * t;
    }
    previous = next;
  }
  return previous.progress;
}
export function cloneEffect(effect: VisualEffect, id = effect.id): VisualEffect {
  return { ...structuredClone(effect), id };
}
