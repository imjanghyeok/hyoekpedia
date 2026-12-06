import type { PublicVisual } from "../visuals/visual-types";

export type ArticlePart = { html: string } | { visual: PublicVisual };

/** Only an exact article marker and a server-approved pinned visual can become a player. */
export function inlineVisualParts(html: string, visuals: PublicVisual[]): ArticlePart[] {
  const approved = new Map(visuals.map((visual) => [visual.slug, visual]));
  const marker =
    /(?:<p><img\b[^>]*>\s*<\/p>\s*)?<p><a href="\/visuals\/([a-z0-9]+(?:-[a-z0-9]+)*)"[^>]*>이 그림의 흐름 재생 보기<\/a><\/p>/g;
  const parts: ArticlePart[] = [];
  let start = 0;
  for (const match of html.matchAll(marker)) {
    const visual = approved.get(match[1]);
    if (!visual || !isTopLevel(html.slice(0, match.index))) continue;
    parts.push({ html: html.slice(start, match.index) }, { visual });
    start = match.index + match[0].length;
  }
  parts.push({ html: html.slice(start) });
  return parts;
}

// Markers inside blockquotes, lists or tables remain part of the original sanitized HTML.
function isTopLevel(prefix: string): boolean {
  const stack: string[] = [];
  const voidTags = new Set(["img", "br", "hr", "input", "wbr"]);
  for (const tag of prefix.matchAll(/<(\/?)([a-z][a-z0-9]*)(?:\s[^<>]*?)?\s*\/?>/gi)) {
    const name = tag[2].toLowerCase();
    if (tag[1]) {
      if (stack.pop() !== name) return false;
    } else if (!voidTags.has(name) && !tag[0].endsWith("/>")) stack.push(name);
  }
  return stack.length === 0;
}
