import { universeConnections } from "./universe-connections";
import type { GraphScene } from "./graph-types";

export type Camera = { yaw: number; pitch: number; zoom: number };
export function createSkyRenderer(canvas: HTMLCanvasElement, scene: GraphScene) {
  const context = canvas.getContext("2d");
  if (!context) return null;
  const edges = scene.edges.map((edge) => {
    const a = scene.positions[edge.a],
      b = scene.positions[edge.b];
    return { ...edge, near: Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 110 };
  });
  const { backbone, membership } = universeConnections(scene);
  const neighbors = scene.nodes.map(() => new Set<number>());
  edges.forEach(({ a, b }) => {
    neighbors[a].add(b);
    neighbors[b].add(a);
  });
  const points = scene.positions.map(() => ({ x: 0, y: 0, z: 0 }));
  const order = points.map((_, i) => i);
  const labelWidths = new Map<string, { text: string; width: number }>();
  let width = 0,
    height = 0;

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context!.setTransform(dpr, 0, 0, dpr, 0, 0);
    labelWidths.clear();
  }
  function outside(left: number, top: number, right: number, bottom: number) {
    return right < -2 || left > width + 2 || bottom < -2 || top > height + 2;
  }
  function draw(camera: Camera, active: number) {
    if (!width || !height) return;
    const ctx = context!;
    ctx.clearRect(0, 0, width, height);
    const cy = Math.cos(camera.yaw),
      sy = Math.sin(camera.yaw),
      cp = Math.cos(camera.pitch),
      sp = Math.sin(camera.pitch);
    const frameScale = Math.min(width, height) * 1.4 * camera.zoom;
    scene.positions.forEach((p, i) => {
      const x = p.x * cy + p.z * sy,
        z = -p.x * sy + p.z * cy;
      const y = p.y * cp - z * sp,
        depth = p.y * sp + z * cp,
        scale = frameScale / (680 - depth);
      points[i].x = width / 2 + x * scale;
      points[i].y = height / 2 + y * scale;
      points[i].z = depth;
    });
    // Soft light follows actual node density; these clouds are decoration, not extra nodes.
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const cloudRadius = Math.min(width, height) * 0.095;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (outside(p.x - cloudRadius, p.y - cloudRadius, p.x + cloudRadius, p.y + cloudRadius))
        continue;
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, cloudRadius);
      glow.addColorStop(0, ["#746ea016", "#518fa616", "#b4987114"][Math.max(0, membership[i]) % 3]);
      glow.addColorStop(1, "#518fa600");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, cloudRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // A sparse actual backbone keeps constellations legible; selection reveals every direct edge.
    for (const kind of ["RELATED", "PREREQUISITE"] as const)
      for (const lit of [false, true])
        for (const near of [false, true]) {
          ctx.strokeStyle = lit
            ? "#e5dfcbd9"
            : near
              ? kind === "RELATED"
                ? "#9dbccd52"
                : "#b5b0cd65"
              : "#8da9bb16";
          ctx.lineWidth = lit ? 1.15 : near ? 0.65 : 0.45;
          ctx.setLineDash(kind === "PREREQUISITE" ? [3, 5] : []);
          ctx.beginPath();
          for (let i = 0; i < edges.length; i++) {
            const edge = edges[i];
            if (!lit && !backbone.has(i)) continue;
            if (
              edge.kind !== kind ||
              edge.near !== near ||
              (edge.a === active || edge.b === active) !== lit
            )
              continue;
            const a = points[edge.a],
              b = points[edge.b];
            if (
              outside(
                Math.min(a.x, b.x),
                Math.min(a.y, b.y),
                Math.max(a.x, b.x),
                Math.max(a.y, b.y)
              )
            )
              continue;
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          }
          ctx.stroke();
        }
    ctx.setLineDash([]);
    ctx.fillStyle = "#b8b4ca90";
    ctx.beginPath();
    for (const edge of edges) {
      if (edge.kind !== "PREREQUISITE" || (edge.a !== active && edge.b !== active)) continue;
      const a = points[edge.a],
        b = points[edge.b],
        distance = Math.hypot(b.x - a.x, b.y - a.y);
      if (distance < 25) continue;
      const dx = (b.x - a.x) / distance,
        dy = (b.y - a.y) / distance;
      const x = b.x - dx * 10,
        y = b.y - dy * 10;
      const leftX = x - dx * 6 - dy * 3,
        leftY = y - dy * 6 + dx * 3;
      const rightX = x - dx * 6 + dy * 3,
        rightY = y - dy * 6 - dx * 3;
      if (
        outside(
          Math.min(x, leftX, rightX),
          Math.min(y, leftY, rightY),
          Math.max(x, leftX, rightX),
          Math.max(y, leftY, rightY)
        )
      )
        continue;
      ctx.moveTo(x, y);
      ctx.lineTo(leftX, leftY);
      ctx.lineTo(rightX, rightY);
      ctx.closePath();
    }
    ctx.fill();
    order.sort((a, b) => points[a].z - points[b].z || a - b);
    for (const i of order) {
      const p = points[i],
        selected = i === active,
        linked = neighbors[active]?.has(i);
      const depthScale = 0.7 + ((p.z + 205) / 410) * 0.6;
      const radius = (selected ? 4.5 : linked ? 2.4 : 1.35 + (i % 5) * 0.12) * depthScale;
      const glow = radius * (selected ? 11 : linked ? 7 : 5);
      if (outside(p.x - glow, p.y - glow, p.x + glow, p.y + glow)) continue;
      const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glow);
      gradient.addColorStop(0, selected ? "#e8d4a96e" : "#a9cddd40");
      gradient.addColorStop(1, "#a9cddd00");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(p.x, p.y, glow, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = selected
        ? "#f7ead0"
        : linked
          ? "#e2eee9"
          : `rgba(181,204,214,${0.45 + depthScale * 0.3})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = "#e6d9b247";
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius + 8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.font = '12px "Hyeok UI", system-ui, sans-serif';
    const boxes: { x: number; y: number; w: number }[] = [];
    const candidates = active >= 0 ? [active, ...(neighbors[active] || [])].slice(0, 7) : [];
    for (const i of candidates) {
      const p = points[i],
        title = scene.nodes[i].title;
      let label = labelWidths.get(title);
      if (!label) {
        const characters = Array.from(title),
          available = Math.max(1, width - 40);
        let text = title;
        while (characters.length && ctx.measureText(text).width > available) {
          characters.pop();
          text = characters.join("") + "…";
        }
        label = { text, width: Math.min(ctx.measureText(text).width + 20, width - 20) };
        labelWidths.set(title, label);
      }
      const w = label.width,
        x = Math.max(10, Math.min(width - w - 10, p.x - w / 2)),
        y = p.y + 17;
      if (
        p.x < 0 ||
        p.x > width ||
        y < 10 ||
        y > height - 30 ||
        boxes.some((b) => x < b.x + b.w + 5 && x + w > b.x - 5 && Math.abs(y - b.y) < 25)
      )
        continue;
      boxes.push({ x, y, w });
      ctx.fillStyle = "#081623d9";
      ctx.fillRect(x, y, w, 24);
      ctx.fillStyle = i === active ? "#eee0bd" : "#bdcdd3";
      ctx.fillText(label.text, x + 10, y + 16);
    }
  }
  function pick(x: number, y: number) {
    let best = -1,
      distance = 18;
    points.forEach((p, i) => {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < distance || (d === distance && best >= 0 && p.z > points[best].z)) {
        best = i;
        distance = d;
      }
    });
    return best;
  }
  return { resize, draw, pick };
}
