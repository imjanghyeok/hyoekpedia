import type { MotionGraphic } from "./motion-graphics";
export type MotionCue = {
  kind: "CONNECTION_PROGRESS" | "HIGHLIGHT";
  startMillis: number;
  durationMillis: number;
  repeatCount: number;
  easing: "LINEAR" | "EASE_IN_OUT";
  direction: "FORWARD" | "REVERSE";
  color: "CYAN" | "GOLD" | "PURPLE" | "GREEN";
  size: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  height: number;
};
export type MotionTimeline = {
  effects?: import("./effect-types").ReviewedEffect[];
  playbackDrive?: "TIMELINE" | "SCROLL";
  durationMillis: number;
  cues: MotionCue[];
  graphics?: MotionGraphic[];
  referenceMillis?: number;
};
export const motionColors = {
  CYAN: "#9eefff",
  GOLD: "#f8d788",
  PURPLE: "#c4adff",
  GREEN: "#8cdec1",
};

/** Pure frame calculation shared by owner preview, review and the public reader. */
export function cueFrame(cue: MotionCue, time: number) {
  const elapsed = time - cue.startMillis;
  if (cue.durationMillis <= 0 || elapsed < 0 || elapsed >= cue.durationMillis * cue.repeatCount)
    return null;
  const phase = (elapsed % cue.durationMillis) / cue.durationMillis;
  const eased = cue.easing === "EASE_IN_OUT" ? phase * phase * (3 - 2 * phase) : phase;
  const progress = cue.direction === "REVERSE" ? 1 - eased : eased;
  return {
    x: cue.x1 + (cue.x2 - cue.x1) * progress,
    y: cue.y1 + (cue.y2 - cue.y1) * progress,
    opacity: 0.2 + 0.8 * Math.sin(Math.PI * phase),
  };
}
