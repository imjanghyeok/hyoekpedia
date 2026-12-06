import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { VisualScenes } from "./visual-scenes";
import { storyPosition } from "./story-position";
it("keeps every reviewed diagram and escaped explanation in the no-JS response", () => {
  const scenes = [0, 1].map((position) => ({
    position,
    caption: "Stage " + position,
    transcript: "<script>example</script>",
    imageUrl: "/api/public/visuals/example/snapshots/id/scenes/" + position + "/export.svg",
    motion: { durationMillis: 8000, cues: [], playbackDrive: "SCROLL" as const },
  }));
  const html = renderToStaticMarkup(<VisualScenes scenes={scenes} />);
  expect(html.match(/<img /g)).toHaveLength(2);
  expect(html.match(/&lt;script&gt;example&lt;\/script&gt;/g)).toHaveLength(2);
  expect(html).not.toContain("<script>");
  expect(html).not.toContain("data-active-stage");
});
it("follows the nearest narrative section forward, backward and across gaps", () => {
  const rects = [
    { top: 0, bottom: 400, height: 400 },
    { top: 500, bottom: 900, height: 400 },
    { top: 1000, bottom: 1400, height: 400 },
  ];
  expect(storyPosition(rects, 700)).toEqual({ index: 1, progress: 0.5 });
  expect(storyPosition(rects, 1200)).toEqual({ index: 2, progress: 0.5 });
  expect(storyPosition(rects, 200)).toEqual({ index: 0, progress: 0.5 });
  expect(storyPosition(rects, 475)).toEqual({ index: 1, progress: 0 });
  expect(storyPosition(rects, -100)).toEqual({ index: 0, progress: 0 });
  expect(storyPosition(rects, 1600)).toEqual({ index: 2, progress: 1 });
});

it("reaches both reference endpoints when the document prevents centering first or last sections", () => {
  const rects = [
    { top: 172, bottom: 757, height: 585 },
    { top: 757, bottom: 1342, height: 585 },
  ];
  expect(storyPosition(rects, 450, { minimum: 450, maximum: 1200 })).toEqual({
    index: 0,
    progress: 0,
  });
  const last = [
    { top: -350, bottom: 235, height: 585 },
    { top: 235, bottom: 820, height: 585 },
  ];
  expect(storyPosition(last, 450, { minimum: -200, maximum: 450 })).toEqual({
    index: 1,
    progress: 1,
  });
});
