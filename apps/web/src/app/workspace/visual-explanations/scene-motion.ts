import { visibleElements } from "./visual-groups";
import { graphicReferenceMillis } from "../../../components/visual-motion/motion-graphics";
import type { MotionCue, MotionTimeline } from "../../../components/visual-motion/motion-timeline";
import type { VisualAnimation, VisualElement, VisualScene } from "./visual-project-types";

/** Matches SafeVisualSvgRenderer and SafeVisualMotion's node-boundary geometry. */
export function connectionGeometry(from: VisualElement, to: VisualElement) {
  const fx = from.x + from.width / 2,
    fy = from.y + from.height / 2;
  const dx = to.x + to.width / 2 - fx,
    dy = to.y + to.height / 2 - fy;
  const length = Math.hypot(dx, dy);
  const boundary = (node: VisualElement) =>
    node.type === "CIRCLE"
      ? Math.min(node.width, node.height) / (2 * Math.hypot(dx, dy))
      : node.type === "DECISION"
        ? 1 / (Math.abs((2 * dx) / node.width) + Math.abs((2 * dy) / node.height))
        : Math.min(
            dx === 0 ? Infinity : node.width / (2 * Math.abs(dx)),
            dy === 0 ? Infinity : node.height / (2 * Math.abs(dy))
          );
  const start = boundary(from) + 4 / length,
    end = 1 - boundary(to) - 8 / length;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return null;
  return {
    x1: Math.round(fx + dx * start),
    y1: Math.round(fy + dy * start),
    x2: Math.round(fx + dx * end),
    y2: Math.round(fy + dy * end),
  };
}

export function sceneMotion(scene: VisualScene): MotionTimeline | null {
  const visible = visibleElements(scene);
  const cues: MotionCue[] = [];
  for (const animation of scene.animations) {
    if (animation.motionVersion !== 1) continue;
    const style = {
      startMillis: animation.startMillis,
      durationMillis: animation.durationMillis,
      repeatCount: animation.repeatCount ?? 1,
      easing: animation.easing ?? "LINEAR",
      direction: animation.direction ?? "FORWARD",
      color: animation.color ?? "CYAN",
      size: animation.size ?? 12,
    } as const;
    if (animation.property === "HIGHLIGHT") {
      const element = visible.find((item) => item.id === animation.targetId);
      if (element)
        cues.push({
          ...style,
          kind: "HIGHLIGHT",
          x1: element.x,
          y1: element.y,
          x2: 0,
          y2: 0,
          width: element.width,
          height: element.height,
        });
    } else if (animation.property === "CONNECTION_PROGRESS") {
      const edge = scene.connections.find((item) => item.id === animation.targetId);
      const from = visible.find((item) => item.id === edge?.fromElementId),
        to = visible.find((item) => item.id === edge?.toElementId);
      const geometry = from && to ? connectionGeometry(from, to) : null;
      if (geometry)
        cues.push({ ...style, ...geometry, kind: "CONNECTION_PROGRESS", width: 0, height: 0 });
    }
  }
  const graphics = (scene.graphics ?? [])
    .filter((graphic) => !graphic.hidden)
    .map(({ id: _id, hidden: _hidden, ...graphic }) => {
      void _id;
      void _hidden;
      return graphic;
    });
  const effects = (scene.effects ?? [])
    .filter((e) => !e.hidden)
    .map(({ id, hidden, locked, ...effect }) => {
      void id;
      void hidden;
      void locked;
      return effect;
    });
  return cues.length || graphics.length || effects.length
    ? {
        durationMillis: scene.durationMillis,
        cues,
        graphics,
        effects,
        playbackDrive: scene.playbackDrive ?? "TIMELINE",
        referenceMillis: graphicReferenceMillis(graphics, scene.durationMillis),
      }
    : null;
}

export function nextMotionId(scene: VisualScene) {
  let index = 1;
  while (scene.animations.some((item) => item.id === `${scene.id}-motion-${index}`)) index++;
  return `${scene.id}-motion-${index}`;
}

export function motionPreset(scene: VisualScene, handshake: boolean): VisualScene {
  // Append after existing cues. Presets never replace previously authored motion.
  let start = Math.max(
    0,
    ...scene.animations.map(
      (item) => item.startMillis + item.durationMillis * (item.repeatCount ?? 1)
    )
  );
  const animations = [...scene.animations];
  const edges = handshake ? scene.connections.slice(0, 1) : scene.connections.slice(0, 3);
  for (const edge of edges) {
    for (const direction of (handshake
      ? ["FORWARD", "REVERSE", "FORWARD"]
      : ["FORWARD", "REVERSE"]) as Array<"FORWARD" | "REVERSE">) {
      const style = {
        motionVersion: 1,
        repeatCount: 1,
        easing: "EASE_IN_OUT",
        direction,
        color: direction === "FORWARD" ? "CYAN" : "GOLD",
        size: 12,
      } as const;
      const traveling: VisualAnimation = {
        ...style,
        id: nextMotionId({ ...scene, animations }),
        targetType: "CONNECTION",
        targetId: edge.id,
        property: "CONNECTION_PROGRESS",
        startMillis: start,
        durationMillis: 1000,
      };
      animations.push(traveling);
      animations.push({
        ...style,
        id: nextMotionId({ ...scene, animations }),
        targetType: "ELEMENT",
        targetId: direction === "FORWARD" ? edge.toElementId : edge.fromElementId,
        property: "HIGHLIGHT",
        startMillis: start + 1000,
        durationMillis: 600,
      });
      start += 1600;
    }
  }
  return { ...scene, animations, durationMillis: Math.max(scene.durationMillis, start) };
}

/** Generic ordered flow has no implicit response, retry, or teaching scenario. */
export function canAddSequenceMotion(scene: VisualScene): boolean {
  const start = Math.max(
    0,
    ...scene.animations.map((cue) => cue.startMillis + cue.durationMillis * (cue.repeatCount ?? 1))
  );
  return (
    scene.connections.length > 0 &&
    scene.durationMillis <= 60000 &&
    scene.animations.length + scene.connections.length * 2 <= 100 &&
    start + scene.connections.length * 1600 <= 60000
  );
}

export function sequentialMotionPreset(scene: VisualScene): VisualScene {
  if (!canAddSequenceMotion(scene)) return scene;
  let start = Math.max(
    0,
    ...scene.animations.map((cue) => cue.startMillis + cue.durationMillis * (cue.repeatCount ?? 1))
  );
  const animations = [...scene.animations];
  for (const edge of scene.connections) {
    animations.push({
      id: nextMotionId({ ...scene, animations }),
      targetType: "CONNECTION",
      targetId: edge.id,
      property: "CONNECTION_PROGRESS",
      startMillis: start,
      durationMillis: 1000,
      motionVersion: 1,
      direction: "FORWARD",
      easing: "EASE_IN_OUT",
      repeatCount: 1,
    });
    animations.push({
      id: nextMotionId({ ...scene, animations }),
      targetType: "ELEMENT",
      targetId: edge.toElementId,
      property: "HIGHLIGHT",
      startMillis: start + 1000,
      durationMillis: 600,
      motionVersion: 1,
      repeatCount: 1,
    });
    start += 1600;
  }
  return { ...scene, animations, durationMillis: Math.max(scene.durationMillis, start) };
}
