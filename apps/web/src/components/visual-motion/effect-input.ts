import { validPlaygroundSource } from "./playground-contract";
import { effectFrame } from "./effect-math";
import type { ReviewedEffect } from "./effect-types";
export type NumericField = {
  path: string;
  label: string;
  min: number;
  max: number;
  integer?: boolean;
};
export function effectNumberFields(effect: ReviewedEffect, duration: number): NumericField[] {
  const fields: NumericField[] = [
    { path: "x", label: "가로 위치", min: 0, max: 1080 - effect.width, integer: true },
    { path: "y", label: "세로 위치", min: 0, max: 1920 - effect.height, integer: true },
    { path: "width", label: "너비", min: 480, max: 1080 - effect.x, integer: true },
    { path: "height", label: "높이", min: 320, max: 1920 - effect.y, integer: true },
    { path: "parallax", label: "스크롤 깊이 (-0.1~0.1)", min: -0.1, max: 0.1 },
  ];
  const add = (path: string, label: string, min: number, max: number, integer = false) =>
    fields.push({ path, label, min, max, integer });
  const point = (path: string) => {
    add(path + ".x", "가로 (0~1)", 0, 1);
    add(path + ".y", "세로 (0~1)", 0, 1);
  };
  effect.keyframes.forEach((_, i) => {
    add("keyframes." + i + ".timeMillis", "시각 (ms)", 0, duration, true);
    add("keyframes." + i + ".progress", "진행 (0~1)", 0, 1);
  });
  effect.path?.points.forEach((_, i) => point("path.points." + i));
  for (const key of ["particles", "typography"] as const)
    effect[key]?.items.forEach((_, i) => {
      point(key + ".items." + i + ".from");
      point(key + ".items." + i + ".to");
      add(key + ".items." + i + ".start", "시작 진행", 0, 1);
      add(key + ".items." + i + ".end", "종료 진행", 0, 1);
    });
  for (const state of ["before", "after"] as const)
    effect.compare?.[state].forEach((_, i) => {
      point("compare." + state + "." + i + ".position");
      add("compare." + state + "." + i + ".width", "도형 너비 (0~1)", 0.05, 1);
      add("compare." + state + "." + i + ".height", "도형 높이 (0~1)", 0.05, 1);
    });
  effect.space?.objects.forEach((_, i) => {
    for (const key of ["position", "separation"] as const)
      for (const axis of ["x", "y", "z"] as const)
        add(
          "space.objects." + i + "." + key + "." + axis,
          (key === "position" ? "위치 " : "분리 ") + axis,
          -100,
          100
        );
    for (const key of ["width", "height", "depth"] as const)
      add(
        "space.objects." + i + "." + key,
        { width: "가로 크기", height: "세로 크기", depth: "깊이" }[key],
        1,
        40
      );
  });
  if (effect.space)
    for (const key of ["from", "to"] as const) {
      add("space." + key + ".yaw", "수평 회전 (-180~180°)", -180, 180);
      add("space." + key + ".pitch", "수직 회전 (-80~80°)", -80, 80);
      add("space." + key + ".zoom", "확대 (0.5~2)", 0.5, 2);
    }
  return fields;
}
export function effectValue(effect: ReviewedEffect, path: string): unknown {
  return path.split(".").reduce<unknown>((value, key) => {
    if (["__proto__", "constructor", "prototype"].includes(key))
      throw new Error("잘못된 필드입니다.");
    return (value as Record<string, unknown>)[key];
  }, effect);
}
export function changeEffect<T extends ReviewedEffect>(effect: T, path: string, value: unknown): T {
  const copy = structuredClone(effect),
    parts = path.split(".");
  if (parts.some((key) => ["__proto__", "constructor", "prototype"].includes(key)))
    throw new Error("잘못된 필드입니다.");
  let target: Record<string, unknown> = copy as unknown as Record<string, unknown>;
  for (const key of parts.slice(0, -1)) target = target[key] as Record<string, unknown>;
  target[parts.at(-1)!] = value;
  return copy;
}
export function parseEffectNumber(text: string, field: NumericField): number | null {
  const value = Number(text);
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim()) &&
    Number.isFinite(value) &&
    value >= field.min &&
    value <= field.max &&
    (!field.integer || Number.isInteger(value))
    ? value
    : null;
}
export function effectProblem(effect: ReviewedEffect, duration: number): string | null {
  if (
    !effect.title.trim() ||
    effect.title.length > 80 ||
    /[\n\r\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(effect.title)
  )
    return "제목을 한 줄로 적어주세요.";
  if (
    duration < 1 ||
    duration > 60000 ||
    !effect.keyframes.length ||
    effect.keyframes.length > 20 ||
    effect.keyframes[0].timeMillis !== 0 ||
    effect.keyframes.some((k, i) => i > 0 && k.timeMillis <= effect.keyframes[i - 1].timeMillis)
  )
    return "0부터 시작하는 시간 순서의 시점을 확인하세요.";
  for (const field of effectNumberFields(effect, duration)) {
    const n = effectValue(effect, field.path);
    if (typeof n !== "number" || parseEffectNumber(String(n), field) === null)
      return field.label + " 범위를 확인하세요.";
  }
  if (effect.kind === "PLAYGROUND" && !validPlaygroundSource(effect.playground?.source))
    return "JavaScript 코드를 1~4096자 사이의 일반 텍스트로 입력하세요.";
  const count = (items: unknown[] | undefined, max: number) =>
    !!items && items.length > 0 && items.length <= max;
  if (
    effect.path &&
    (!count(effect.path.points, 32) ||
      effect.path.points.length < 2 ||
      effect.path.points.every(
        (p) => p.x === effect.path!.points[0].x && p.y === effect.path!.points[0].y
      ))
  )
    return "서로 다른 위치의 선 점을 두 개 이상 그리세요.";
  const safeLabel = (text: string) =>
    text.trim() && text.length <= 12 && !/[\n\r\u0000-\u001f]/.test(text);
  for (const key of ["particles", "typography"] as const)
    if (effect[key]) {
      if (!count(effect[key]!.items, key === "particles" ? 32 : 6)) return "항목 수를 확인하세요.";
      for (const item of effect[key]!.items) {
        if (item.start >= item.end) return "시작은 종료보다 작아야 합니다.";
        if ("text" in item && !safeLabel(item.text)) return "문구를 12자 이내 한 줄로 적어주세요.";
      }
    }
  if (
    effect.lines &&
    (!count(effect.lines.text, 16) ||
      effect.lines.text.some(
        (line) => line.length > 80 || /[\n\r\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(line)
      ) ||
      effect.height < 112 + effect.lines.text.length * 28)
  )
    return "16줄 이내로 적고 줄이 들어갈 높이를 확보하세요.";
  for (const state of ["before", "after"] as const)
    if (effect.compare) {
      if (
        !count(effect.compare[state], 16) ||
        effect.compare[state].some(
          (m) => !safeLabel(m.label) || m.position.x + m.width > 1 || m.position.y + m.height > 1
        )
      )
        return "비교 상태의 문구와 도형 범위를 확인하세요.";
    }
  if (
    effect.space &&
    (!count(effect.space.objects, 16) ||
      effect.space.objects.some(
        (s) =>
          !safeLabel(s.label) ||
          (s.shape === "SPHERE" && (s.width !== s.height || s.width !== s.depth))
      ))
  )
    return "3D 객체의 이름·수·구의 동일한 크기를 확인하세요.";
  try {
    for (const p of [0, 1])
      for (const primitive of effectFrame(effect, p).primitives)
        if (
          primitive.points.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))
        )
          return "그림 좌표를 확인하세요.";
  } catch (error) {
    return error instanceof Error ? error.message : "그림을 만들지 못했습니다.";
  }
  return null;
}
