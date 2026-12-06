export type MotionFileFormat = "gif" | "mp4";
export const MAX_MEDIA_BYTES = 16 * 1024 * 1024;
export const MAX_MEDIA_MILLIS = 12_000;
export const MEDIA_TIMEOUT_MILLIS = 90_000;
export type FramePlan = {
  rendererVersion: string;
  durationMillis: number;
  width: number;
  height: number;
  contentHeight: number;
};
export type MediaSettings = {
  format: MotionFileFormat;
  width: number;
  height: number;
  fps: 10 | 30;
  frameCount: number;
  startMillis: number;
  endMillis: number;
};
export class MediaExportError extends Error {
  constructor(
    public readonly reason:
      | "input"
      | "busy"
      | "unsupported"
      | "session"
      | "frame"
      | "codec"
      | "limit"
      | "timeout"
      | "cancelled"
  ) {
    super(reason);
  }
}
export function mediaSettings(
  plan: FramePlan,
  format: MotionFileFormat,
  startMillis: number,
  endMillis: number
): MediaSettings {
  if (
    plan.rendererVersion !== "svg-motion-v12-frame1" ||
    plan.width !== 1080 ||
    plan.height !== 1920 ||
    !Number.isInteger(plan.durationMillis) ||
    plan.durationMillis < 1 ||
    plan.durationMillis > 60_000 ||
    !Number.isInteger(plan.contentHeight) ||
    plan.contentHeight < 320 ||
    plan.contentHeight > 1920 ||
    !Number.isInteger(startMillis) ||
    !Number.isInteger(endMillis) ||
    startMillis < 0 ||
    endMillis > plan.durationMillis ||
    endMillis - startMillis < 250 ||
    endMillis - startMillis > MAX_MEDIA_MILLIS ||
    !["gif", "mp4"].includes(format)
  )
    throw new MediaExportError("input");
  const fps = format === "gif" ? 10 : 30;
  return {
    format,
    width: 640,
    height: Math.ceil((plan.contentHeight * 640) / 1080 / 2) * 2,
    fps,
    frameCount: Math.ceil(((endMillis - startMillis) * fps) / 1000),
    startMillis,
    endMillis,
  };
}
/** Include both selected endpoints; fixed-rate file duration rounds up to one frame. */
export function sourceFrameMillis(settings: MediaSettings, index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= settings.frameCount)
    throw new MediaExportError("input");
  return (
    settings.startMillis +
    Math.round((index * (settings.endMillis - settings.startMillis)) / (settings.frameCount - 1))
  );
}
export function validMediaSettings(value: unknown): value is MediaSettings {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    Object.keys(v).length === 7 &&
    (v.format === "gif" || v.format === "mp4") &&
    v.width === 640 &&
    typeof v.height === "number" &&
    Number.isInteger(v.height) &&
    v.height >= 190 &&
    v.height <= 1138 &&
    v.height % 2 === 0 &&
    typeof v.fps === "number" &&
    v.fps === (v.format === "gif" ? 10 : 30) &&
    typeof v.frameCount === "number" &&
    Number.isInteger(v.frameCount) &&
    v.frameCount >= 3 &&
    v.frameCount <= 360 &&
    typeof v.startMillis === "number" &&
    Number.isInteger(v.startMillis) &&
    v.startMillis >= 0 &&
    typeof v.endMillis === "number" &&
    Number.isInteger(v.endMillis) &&
    v.endMillis <= 60_000 &&
    v.endMillis - v.startMillis >= 250 &&
    v.endMillis - v.startMillis <= MAX_MEDIA_MILLIS &&
    v.frameCount === Math.ceil(((v.endMillis - v.startMillis) * v.fps) / 1000)
  );
}
