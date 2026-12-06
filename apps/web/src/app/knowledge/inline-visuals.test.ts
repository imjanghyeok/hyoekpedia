import { expect, it } from "vitest";
import { inlineVisualParts } from "./inline-visuals";
import type { PublicVisual } from "../visuals/visual-types";
const visual: PublicVisual = {
  slug: "reviewed",
  title: "승인 그림",
  summary: "",
  visibility: "PUBLIC",
  rendererVersion: "svg-motion-v2",
  publishedAt: "",
  updatedAt: "",
  scenes: [],
};
it("only embeds the pinned visual at an exact marker and preserves surrounding article HTML", () => {
  const html =
    '<h2 id="section-1">절</h2><p><img src="/api/public/assets/a" alt="그림" /></p>\n<p><a href="/visuals/reviewed">이 그림의 흐름 재생 보기</a></p><p>뒷문단</p>';
  expect(inlineVisualParts(html, [visual])).toEqual([
    { html: '<h2 id="section-1">절</h2>' },
    { visual },
    { html: "<p>뒷문단</p>" },
  ]);
  expect(inlineVisualParts(html, [])).toEqual([{ html }]);
});
it("keeps unlinked, external, encoded and ordinary links as sanitized article content", () => {
  for (const link of [
    "/visuals/unlinked",
    "https://evil.test/visuals/reviewed",
    "/visuals/%72eviewed",
  ]) {
    const html = `<p><a href="${link}">이 그림의 흐름 재생 보기</a></p>`;
    expect(inlineVisualParts(html, [visual])).toEqual([{ html }]);
  }
  const html = '<p><a href="/visuals/reviewed">일반 참고 링크</a></p>';
  expect(inlineVisualParts(html, [visual])).toEqual([{ html }]);
});

it("preserves blockquote and list nesting instead of splitting their HTML", () => {
  const marker = '<p><a href="/visuals/reviewed">이 그림의 흐름 재생 보기</a></p>';
  for (const html of [
    `<blockquote><p>앞</p>${marker}<p>뒤</p></blockquote>`,
    `<ul><li>${marker}</li></ul>`,
  ]) {
    expect(inlineVisualParts(html, [visual])).toEqual([{ html }]);
  }
});
