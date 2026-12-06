import { expect, it } from "vitest";
import { mediaSettings, sourceFrameMillis, validMediaSettings } from "./media-export-contract";
const plan = {
  rendererVersion: "svg-motion-v12-frame1",
  durationMillis: 60000,
  width: 1080,
  height: 1920,
  contentHeight: 1920,
};
it("bounds clip resources and includes selected endpoints at fixed file cadence", () => {
  const settings = mediaSettings(plan, "mp4", 2000, 14000);
  expect(validMediaSettings(settings)).toBe(true);
  expect(settings).toMatchObject({ width: 640, height: 1138, fps: 30, frameCount: 360 });
  expect(sourceFrameMillis(settings, 0)).toBe(2000);
  expect(sourceFrameMillis(settings, 359)).toBe(14000);
  const gif = mediaSettings({ ...plan, contentHeight: 320 }, "gif", 0, 250);
  expect(gif).toMatchObject({ height: 190, fps: 10, frameCount: 3 });
  expect(sourceFrameMillis(gif, 1)).toBe(125);
  expect(gif.frameCount / gif.fps).toBe(0.3);
});
it("rejects unknown versions, unsafe dimensions, invalid intervals and Worker additions", () => {
  for (const p of [
    { ...plan, rendererVersion: "future" },
    { ...plan, width: 500 },
    { ...plan, contentHeight: 0 },
    { ...plan, durationMillis: NaN },
  ])
    expect(() => mediaSettings(p, "gif", 0, 1000)).toThrow();
  for (const [start, end] of [
    [-1, 1000],
    [0, 12001],
    [0, 249],
    [0, Infinity],
    [0, 60001],
    [1.2, 2000],
  ])
    expect(() => mediaSettings(plan, "mp4", start, end)).toThrow();
  const settings = mediaSettings(plan, "gif", 0, 1000);
  for (const invalid of [
    { ...settings, url: "https://invalid.test" },
    { ...settings, fps: 60 },
    { ...settings, frameCount: 500 },
    { ...settings, height: 191 },
    null,
  ])
    expect(validMediaSettings(invalid)).toBe(false);
  expect(() => sourceFrameMillis(settings, -1)).toThrow();
  expect(() => sourceFrameMillis(settings, settings.frameCount)).toThrow();
});
