import type {
  ReviewedEffect,
  EffectShape,
  EffectColor,
  Camera,
  Point,
  Vector,
} from "./effect-types";
export type Primitive = {
  kind: string;
  points: Point[];
  text: string;
  color: string;
  font: number;
  opacity: number;
  clipLeft: number;
  clipRight: number;
};
const colors: Record<EffectColor, string> = {
  CYAN: "#8bd3ff",
  GOLD: "#f1c875",
  PURPLE: "#c5a1f3",
  GREEN: "#81d8b7",
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp = (a: Point, b: Point, t: number) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const interval = (p: number, start: number, end: number) =>
  clamp((p - start) / (end - start), 0, 1);
export function textUnits(text: string) {
  return [...text].reduce((sum, char) => {
    const p = char.codePointAt(0)!;
    return (
      sum +
      (p > 0xffff
        ? 1.2
        : p < 32 || p > 126 || "WMwm@#%".includes(char)
          ? 1
          : /[A-Z]/.test(char)
            ? 0.9
            : /[a-z0-9]/.test(char)
              ? 0.65
              : 0.7)
    );
  }, 0);
}
function triangleRadius(x: number, y: number) {
  const vertices = [
    [0, -1],
    [1, 1],
    [-1, 1],
  ];
  let best = Infinity;
  for (let i = 0; i < 3; i++) {
    const [ax, ay] = vertices[i],
      dx = vertices[(i + 1) % 3][0] - ax,
      dy = vertices[(i + 1) % 3][1] - ay,
      divisor = x * dy - y * dx;
    if (Math.abs(divisor) < 1e-12) continue;
    const radius = (ax * dy - ay * dx) / divisor,
      t = (ax * y - ay * x) / divisor;
    if (radius >= 0 && t >= -1e-9 && t <= 1 + 1e-9) best = Math.min(best, radius);
  }
  return best;
}
export function contour(shape: EffectShape, x: number, y: number, rx: number, ry: number): Point[] {
  if (shape === "CIRCLE") {
    const radius = Math.min(rx, ry);
    rx = radius;
    ry = radius;
  }
  return Array.from({ length: 32 }, (_, i) => {
    const a = (i * Math.PI * 2) / 32,
      c = Math.cos(a),
      s = Math.sin(a),
      r =
        shape === "CIRCLE"
          ? 1
          : shape === "RECT"
            ? 1 / Math.max(Math.abs(c), Math.abs(s))
            : shape === "DIAMOND"
              ? 1 / (Math.abs(c) + Math.abs(s))
              : triangleRadius(c, s);
    return { x: x + c * r * rx, y: y + s * r * ry };
  });
}
export function effectFrame(
  effect: ReviewedEffect,
  progress: number,
  camera?: Camera
): { progress: number; primitives: Primitive[] } {
  if (!Number.isFinite(progress) || progress < 0 || progress > 1)
    throw new Error("진행 범위를 확인하세요.");
  const items: Primitive[] = [],
    width = effect.width - 48,
    height = effect.height - 112;
  const point = (p: Point) => ({ x: 24 + p.x * width, y: 96 + p.y * height });
  const primitive = (kind: string, points: Point[], color: string, opacity = 1) =>
    items.push({
      kind,
      points,
      text: "",
      color,
      font: 0,
      opacity,
      clipLeft: 0,
      clipRight: effect.width,
    });
  const text = (
    value: string,
    x: number,
    y: number,
    available: number,
    opacity = 1,
    color = "#e8f1ff"
  ) => {
    const font = Math.min(24, Math.floor(available / Math.max(1, textUnits(value))));
    if (font < 12) throw new Error("글자가 들어갈 공간을 늘리세요.");
    items.push({
      kind: "TEXT",
      points: [{ x, y }],
      text: value,
      color,
      font,
      opacity,
      clipLeft: 0,
      clipRight: effect.width,
    });
  };
  switch (effect.kind) {
    case "PLAYGROUND": {
      const rows = effect.playground!.source.split(/\r\n|\r|\n|\u2028|\u2029/);
      const count = Math.min(16, rows.length, Math.floor(height / 28));
      for (let i = 0; i < count; i++) {
        const value = rows[i].replace(/\t/g, "    ");
        let line = i + 1 + " ",
          at = 0;
        for (const next of value) {
          if (textUnits(line + next) > width / 16 - 1) break;
          line += next;
          at += next.length;
        }
        if (at < value.length) line += "…";
        const font = Math.min(24, Math.floor(width / Math.max(1, textUnits(line))));
        items.push({
          kind: "CODE",
          points: [{ x: 24, y: 112 + i * 28 }],
          text: line,
          color: "#e8f1ff",
          font,
          opacity: 1,
          clipLeft: 0,
          clipRight: effect.width,
        });
      }
      break;
    }
    case "PATH_DRAW": {
      const points = effect.path!.points.map(point);
      primitive("LINE", points, colors[effect.path!.color], 0.2);
      const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
      let remaining =
        progress * points.slice(1).reduce((sum, p, i) => sum + distance(points[i], p), 0);
      const visible = [points[0]];
      for (let i = 1; i < points.length; i++) {
        const segment = distance(points[i - 1], points[i]);
        if (remaining < segment) {
          visible.push(lerp(points[i - 1], points[i], segment === 0 ? 0 : remaining / segment));
          break;
        }
        visible.push(points[i]);
        remaining -= segment;
      }
      if (visible.length > 1) primitive("LINE", visible, colors[effect.path!.color]);
      break;
    }
    case "MORPH": {
      const m = effect.morph!,
        from = contour(m.from, effect.width / 2, 96 + height / 2, width * 0.3, height * 0.4),
        to = contour(m.to, effect.width / 2, 96 + height / 2, width * 0.3, height * 0.4);
      primitive(
        "POLYGON",
        from.map((p, i) => lerp(p, to[i], progress)),
        colors[m.color]
      );
      break;
    }
    case "PARTICLES":
      for (const p of effect.particles!.items) {
        const from = point(p.from),
          to = point(p.to),
          at = lerp(from, to, interval(progress, p.start, p.end));
        primitive("LINE", [from, to], colors[p.color], 0.16);
        primitive(
          "POLYGON",
          contour("CIRCLE", at.x, at.y, 7, 7),
          colors[p.color],
          progress < p.start ? 0.2 : 1
        );
      }
      break;
    case "KINETIC_TEXT":
      for (const t of effect.typography!.items) {
        const at = lerp(point(t.from), point(t.to), interval(progress, t.start, t.end));
        text(
          t.text,
          clamp(at.x, 100, effect.width - 100),
          clamp(at.y, 120, effect.height - 24),
          Math.min(width, 192),
          progress < t.start ? 0.2 : 1,
          colors[t.color]
        );
      }
      break;
    case "TERMINAL":
    case "CODE_HIGHLIGHT": {
      const lines = effect.lines!.text,
        visible = effect.kind === "TERMINAL" ? Math.ceil(progress * lines.length) : lines.length,
        active = Math.min(lines.length - 1, Math.floor(progress * lines.length));
      for (let i = 0; i < visible; i++) {
        const y = 112 + i * 28;
        if (effect.kind === "CODE_HIGHLIGHT" && active === i)
          primitive(
            "POLYGON",
            [
              { x: 24, y: y - 22 },
              { x: effect.width - 24, y: y - 22 },
              { x: effect.width - 24, y: y + 6 },
              { x: 24, y: y + 6 },
            ],
            "#33445c"
          );
        const value = i + 1 + "  " + lines[i],
          font = Math.min(24, Math.floor(width / Math.max(1, textUnits(value))));
        if (font < 16) throw new Error("코드 줄을 줄이거나 그림 너비를 늘리세요.");
        items.push({
          kind: "TEXT",
          points: [{ x: effect.width / 2, y }],
          text: value,
          color: "#e8f1ff",
          font,
          opacity: effect.kind === "CODE_HIGHLIGHT" && i !== active ? 0.65 : 1,
          clipLeft: 0,
          clipRight: effect.width,
        });
      }
      break;
    }
    case "BEFORE_AFTER": {
      const split = 24 + width * progress;
      for (const [marks, left, right] of [
        [effect.compare!.before, split, effect.width],
        [effect.compare!.after, 0, split],
      ] as const) {
        for (const mark of marks) {
          const p = point(mark.position),
            w = mark.width * width,
            h = mark.height * height,
            labelWidth =
              mark.shape === "CIRCLE"
                ? Math.min(w, h)
                : mark.shape === "TRIANGLE"
                  ? w * 0.5
                  : mark.shape === "DIAMOND"
                    ? w * 0.7
                    : w,
            font = Math.min(24, Math.floor((labelWidth - 8) / Math.max(1, textUnits(mark.label))));
          if (font < 12 || h < font + 8) throw new Error("비교 도형의 글자 공간을 늘리세요.");
          items.push({
            kind: "POLYGON",
            points: contour(mark.shape, p.x + w / 2, p.y + h / 2, w / 2, h / 2),
            text: "",
            color: colors[mark.color],
            font: 0,
            opacity: 1,
            clipLeft: left,
            clipRight: right,
          });
          items.push({
            kind: "TEXT",
            points: [{ x: p.x + w / 2, y: p.y + h / 2 + font / 3 }],
            text: mark.label,
            color: "#0b1220",
            font,
            opacity: 1,
            clipLeft: left,
            clipRight: right,
          });
        }
      }
      primitive(
        "LINE",
        [
          { x: split, y: 96 },
          { x: split, y: effect.height - 16 },
        ],
        "#f1c875"
      );
      break;
    }
    case "SCENE_3D": {
      const space = effect.space!;
      let yaw = space.mode === "ISOMETRIC" ? 45 : mix(space.from.yaw, space.to.yaw, progress),
        pitch =
          space.mode === "ISOMETRIC" ? 35.264 : mix(space.from.pitch, space.to.pitch, progress),
        zoom = mix(space.from.zoom, space.to.zoom, progress);
      if (camera) {
        yaw = camera.yaw;
        pitch = camera.pitch;
        zoom = camera.zoom;
      }
      const cy = Math.cos((yaw * Math.PI) / 180),
        sy = Math.sin((yaw * Math.PI) / 180),
        cp = Math.cos((pitch * Math.PI) / 180),
        sp = Math.sin((pitch * Math.PI) / 180);
      const rotate = (p: Vector) => {
        const x = p.x * cy + p.z * sy,
          z = -p.x * sy + p.z * cy;
        return { x, y: p.y * cp - z * sp, z: p.y * sp + z * cp };
      };
      const norm = (p: Vector) => Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
      const radius = Math.max(
        ...space.objects.map(
          (s) =>
            norm(s.position) +
            (space.mode === "EXPLODE" ? norm(s.separation) : 0) +
            Math.sqrt(s.width * s.width + s.height * s.height + s.depth * s.depth) / 2
        )
      );
      const scale = (Math.min(width, height) / (2 * radius + 48)) * zoom,
        faces: { points: Point[]; depth: number; color: string; opacity: number }[] = [],
        labels: Primitive[] = [];
      for (const s of space.objects) {
        const t = space.mode === "EXPLODE" ? progress : 0,
          x = s.position.x + s.separation.x * t,
          y = s.position.y + s.separation.y * t,
          z = s.position.z + s.separation.z * t,
          center = rotate({ x, y, z }),
          at = { x: effect.width / 2 + center.x * scale, y: 96 + height / 2 - center.y * scale };
        if (s.shape === "SPHERE")
          faces.push({
            points: contour("CIRCLE", at.x, at.y, (s.width / 2) * scale, (s.width / 2) * scale),
            depth: center.z,
            color: colors[s.color],
            opacity: 1,
          });
        else {
          const vertices = Array.from({ length: 8 }, (_, i) =>
            rotate({
              x: x + ((i % 2 === 0 ? -1 : 1) * s.width) / 2,
              y: y + ((Math.floor(i / 2) % 2 === 0 ? -1 : 1) * s.height) / 2,
              z: z + ((Math.floor(i / 4) === 0 ? -1 : 1) * s.depth) / 2,
            })
          );
          for (const side of [
            [0, 1, 3, 2],
            [4, 5, 7, 6],
            [0, 1, 5, 4],
            [2, 3, 7, 6],
            [0, 2, 6, 4],
            [1, 3, 7, 5],
          ]) {
            faces.push({
              points: side.map((i) => ({
                x: effect.width / 2 + vertices[i].x * scale,
                y: 96 + height / 2 - vertices[i].y * scale,
              })),
              depth: side.reduce((sum, i) => sum + vertices[i].z, 0) / 4,
              color: colors[s.color],
              opacity: 0.65 + ((0.05 * faces.length) % 0.3),
            });
          }
        }
        labels.push({
          kind: "TEXT",
          points: [
            {
              x: clamp(at.x, 150, effect.width - 150),
              y: clamp(at.y - 18, 120, effect.height - 24),
            },
          ],
          text: s.label,
          color: "#e8f1ff",
          font: 24,
          opacity: 1,
          clipLeft: 0,
          clipRight: effect.width,
        });
      }
      faces.sort((a, b) => a.depth - b.depth);
      faces.forEach((f) => primitive("POLYGON", f.points, f.color, f.opacity));
      items.push(...labels);
      break;
    }
  }
  const drift = effect.parallax * height * (progress - 0.5);
  return {
    progress,
    primitives: items.map((p) => ({
      ...p,
      points: p.points.map((point) => ({
        ...point,
        y:
          p.kind === "TEXT" || p.kind === "CODE"
            ? clamp(point.y + drift, 84 + p.font + 4, effect.height - 16)
            : point.y + drift,
      })),
    })),
  };
}
