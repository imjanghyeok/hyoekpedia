import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
vi.mock("@/lib/public-server", () => ({ getPublicKnowledgePage: vi.fn(), getPublicTags: vi.fn() }));
vi.mock("../public-shell", () => ({ PublicShell: () => null }));
import { getPublicKnowledgePage, getPublicTags } from "@/lib/public-server";
import SearchPage, { metadata } from "./page";
import { publicSearchQuery } from "./search-query";
const getPage = vi.mocked(getPublicKnowledgePage);
const item = {
  title: "한글 100% _ \\ topic",
  slug: "reviewed-note",
  summary: "Reviewed summary",
  knowledgeMaturity: "VERIFIED" as const,
  publishedAt: "2026-08-13T01:00:00Z",
  updatedAt: "2026-08-13T01:00:00Z",
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getPublicTags).mockResolvedValue({ kind: "ok", data: [] });
});
it("keeps the Java trim boundary and selects the first repeated query", () => {
  expect(publicSearchQuery([" \t한글\n", "ignored"])).toBe("한글");
  expect(publicSearchQuery("\u00a0한글\u00a0")).toBe("\u00a0한글\u00a0");
});
it.each([undefined, "   ", "x".repeat(201), "x\0y"])(
  "does not fetch for empty or invalid query %s",
  async (q) => {
    const html = renderToStaticMarkup(await SearchPage({ searchParams: Promise.resolve({ q }) }));
    expect(getPage).not.toHaveBeenCalled();
    expect(html).not.toContain("검색 결과 0개");
  }
);
it("passes only normalized query to the public API and preserves it in navigation", async () => {
  getPage.mockResolvedValue({
    kind: "ok",
    data: { items: [item], page: 1, size: 20, totalElements: 41, totalPages: 3 },
  });
  const html = renderToStaticMarkup(
    await SearchPage({ searchParams: Promise.resolve({ q: " 한글 & 100% ", page: "1" }) })
  );
  expect(getPage).toHaveBeenCalledWith(1, 20, "한글 & 100%", "");
  expect(html).toContain("검색 결과");
  expect(html).toContain("전체 41개");
  expect(html).toContain("q=%ED%95%9C%EA%B8%80+%26+100%25&amp;page=2");
  expect(html).toContain('href="/knowledge/reviewed-note?returnTo=%2Fsearch');
  expect(html).toContain("Reviewed summary");
});
it("distinguishes unavailable, no results and out-of-range pages", async () => {
  getPage.mockResolvedValue({ kind: "unavailable" });
  const failure = renderToStaticMarkup(
    await SearchPage({ searchParams: Promise.resolve({ q: "topic" }) })
  );
  expect(failure).toContain('role="alert"');
  expect(failure).toContain("다시 시도");
  expect(failure).not.toContain("검색 결과가 없습니다.");
  getPage.mockResolvedValue({
    kind: "ok",
    data: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 },
  });
  const empty = renderToStaticMarkup(
    await SearchPage({ searchParams: Promise.resolve({ q: "topic" }) })
  );
  expect(empty).toContain("검색 결과가 없습니다.");
  getPage.mockResolvedValue({
    kind: "ok",
    data: { items: [], page: 10, size: 20, totalElements: 1, totalPages: 1 },
  });
  const stale = renderToStaticMarkup(
    await SearchPage({ searchParams: Promise.resolve({ q: "topic", page: "10" }) })
  );
  expect(stale).toContain('href="/search?q=topic"');
  expect(stale).not.toContain("검색 결과가 없습니다.");
});
it("does not place search terms in indexable metadata", () => {
  expect(metadata.robots).toEqual({ index: false, follow: true });
  expect(metadata.referrer).toBe("no-referrer");
});

it("supports tag-only filtering and keeps tag plus query across pagination", async () => {
  getPage.mockResolvedValue({
    kind: "ok",
    data: { items: [item], page: 0, size: 20, totalElements: 21, totalPages: 2 },
  });
  const html = renderToStaticMarkup(
    await SearchPage({ searchParams: Promise.resolve({ tag: "한글 & tag" }) })
  );
  expect(getPage).toHaveBeenCalledWith(0, 20, "", "한글 & tag");
  expect(html).toContain("tag=%ED%95%9C%EA%B8%80+%26+tag&amp;page=1");
});
