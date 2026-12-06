import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { RecentWork } from "./recent-work";
import type { PublicKnowledgeSummary } from "../public-types";

const document = (slug: string, section: "JOURNAL" | "DICTIONARY"): PublicKnowledgeSummary => ({
  slug,
  title: slug,
  summary: null,
  articleSection: section,
  knowledgeMaturity: "SEED",
  publishedAt: section === "JOURNAL" ? "2026-10-01T00:00:00Z" : "2026-10-29T00:00:00Z",
  updatedAt: section === "JOURNAL" ? "2026-10-01T00:00:00Z" : "2026-10-29T00:00:00Z",
});
const page = <T,>(items: T[]) => ({
  items,
  page: 0,
  size: 7,
  totalElements: items.length,
  totalPages: 1,
});

it("keeps three Journals visible during a Dictionary publishing burst without duplicates", () => {
  const dictionaries = Array.from({ length: 7 }, (_, i) => document(`term-${i}`, "DICTIONARY"));
  const journals = Array.from({ length: 3 }, (_, i) => document(`story-${i}`, "JOURNAL"));
  const html = renderToStaticMarkup(
    <RecentWork
      journals={{ kind: "ok", data: page(journals) }}
      result={{
        kind: "ok",
        data: page([...dictionaries, journals[0]]),
      }}
    />
  );
  expect(html.match(/<li>/g)).toHaveLength(6);
  for (const d of journals)
    expect(html.match(new RegExp(`href="/knowledge/${d.slug}"`, "g"))).toHaveLength(1);
  expect(html).toContain("Dictionary · 개념과 용어");
  expect(html).toContain("Journal · 기술 이야기");
  expect(html.indexOf("term-0")).toBeLessThan(html.indexOf("story-0"));
});

it("retains available Journals when the mixed article query fails", () => {
  const html = renderToStaticMarkup(
    <RecentWork
      result={{ kind: "unavailable" }}
      journals={{ kind: "ok", data: page([document("survivor", "JOURNAL")]) }}
    />
  );
  expect(html).toContain("survivor");
  expect(html).toContain('role="status"');
  expect(html).not.toContain("아직 공개된 글이 없습니다");
});

it("reports a failed Journal query while preserving the public article list", () => {
  const html = renderToStaticMarkup(
    <RecentWork
      result={{ kind: "ok", data: page([document("term", "DICTIONARY")]) }}
      journals={{ kind: "unavailable" }}
    />
  );
  expect(html).toContain("최근 저널을 불러오지 못했습니다");
  expect(html).toContain('href="/knowledge/term"');
  expect(html).not.toContain("아직 공개된 글이 없습니다");
});

it("shows an updated old Journal first without rewriting its original date and breaks ties by destination", () => {
  const updated = { ...document("a-old", "JOURNAL"), updatedAt: "2026-10-30T00:00:00Z" };
  const tied = { ...updated, slug: "b-old", title: "b-old" };
  const html = renderToStaticMarkup(
    <RecentWork
      result={{ kind: "ok", data: page([document("term", "DICTIONARY")]) }}
      journals={{ kind: "ok", data: page([tied, updated]) }}
    />
  );
  expect(html.indexOf("a-old")).toBeLessThan(html.indexOf("b-old"));
  expect(html.indexOf("b-old")).toBeLessThan(html.indexOf('href="/knowledge/term"'));
  expect(html).toContain('dateTime="2026-10-30T00:00:00Z"');
  expect(html).toContain("수정 · ");
  expect(updated.publishedAt).toBe("2026-10-01T00:00:00Z");
});
