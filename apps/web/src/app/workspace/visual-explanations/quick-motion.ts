import { nextMotionId } from "./scene-motion";
import type { VisualScene, VisualAnimation } from "./visual-project-types";

export type QuickMotion = "FORWARD" | "ROUND_TRIP" | "REPEAT" | "PULSE" | "ARRIVAL";
/** Compose existing reviewed cues; never introduce new renderer properties. */
export function quickMotion(
  scene: VisualScene,
  effect: QuickMotion,
  targetId?: string
): VisualScene {
  const element = scene.elements.find((item) => item.id === targetId && !item.hidden);
  const edge = scene.connections.find((item) => item.id === targetId);
  if (scene.durationMillis > 60000 || (effect === "PULSE" ? !element : !edge)) return scene;
  let start = Math.max(
    0,
    ...scene.animations.map((cue) => cue.startMillis + cue.durationMillis * (cue.repeatCount ?? 1))
  );
  const animations = [...scene.animations];
  function cue(
    targetType: VisualAnimation["targetType"],
    id: string,
    property: VisualAnimation["property"],
    direction: "FORWARD" | "REVERSE" = "FORWARD",
    repeatCount = 1
  ) {
    animations.push({
      id: nextMotionId({ ...scene, animations }),
      targetType,
      targetId: id,
      property,
      motionVersion: 1,
      startMillis: start,
      durationMillis: 1000,
      direction,
      repeatCount,
      easing: "EASE_IN_OUT",
    });
    start += 1000 * repeatCount;
  }
  if (effect === "PULSE") cue("ELEMENT", element!.id, "HIGHLIGHT", "FORWARD", 3);
  else {
    cue("CONNECTION", edge!.id, "CONNECTION_PROGRESS", "FORWARD", effect === "REPEAT" ? 3 : 1);
    if (effect === "ROUND_TRIP") cue("CONNECTION", edge!.id, "CONNECTION_PROGRESS", "REVERSE");
    if (effect === "ARRIVAL") cue("ELEMENT", edge!.toElementId, "HIGHLIGHT");
  }
  if (start > 60000 || animations.length > 100) return scene;
  return { ...scene, animations, durationMillis: Math.max(scene.durationMillis, start) };
}
