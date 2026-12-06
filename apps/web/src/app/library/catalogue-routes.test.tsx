import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
vi.mock("@/lib/server-api", () => ({ publicSiteOrigin: () => "https://test.invalid" }));
vi.mock("@/lib/site-identity", () => import("../../lib/site-identity"));
vi.mock("@/lib/public-server", () => ({
  getPublicKnowledgePage: vi.fn(),
  getPublicTopicPage: vi.fn(),
  getPublicTopics: vi.fn().mockResolvedValue({
    kind: "ok",
    data: {
      totalDocuments: 80,
      items: [{ slug: "web-network", title: "웹·네트워크", documentCount: 27 }],
    },
  }),
  getPublicTags: vi
    .fn()
    .mockResolvedValue({ kind: "ok", data: [{ normalizedName: "홈랩", displayName: "홈랩" }] }),
}));
vi.mock("../reading-paths/server", () => ({
  readingPaths: vi.fn().mockResolvedValue({
    kind: "ok",
    data: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 },
  }),
}));
vi.mock("../constellation/constellation", () => ({ Constellation: () => null }));
vi.mock("../public-shell", () => ({ PublicShell: () => null }));
import { getPublicKnowledgePage, getPublicTopics, getPublicTopicPage } from "@/lib/public-server";
import Home from "../main/page";
import LibraryPage from "./page";
const getPage = vi.mocked(getPublicKnowledgePage);
const item = {
  title: "Reviewed note",
  slug: "reviewed-note",
  summary: null,
  knowledgeMaturity: "VERIFIED" as const,
  publishedAt: "2026-08-13T01:00:00Z",
  updatedAt: "2026-08-13T01:00:00Z",
};
beforeEach(() => {
  vi.clearAllMocks();
});
for (const [path, route, size] of [["/library", LibraryPage, 24]] as const) {
  it(`${path} uses the query page, total count and catalogue links`, async () => {
    getPage.mockResolvedValue({
      kind: "ok",
      data: { items: [item], page: 1, size, totalElements: 101, totalPages: 3 },
    });
    const html = renderToStaticMarkup(
      await route({ searchParams: Promise.resolve({ page: "1" }) })
    );
    expect(getPage).toHaveBeenCalledWith(1, size, undefined, undefined, "JOURNAL");
    expect(html).toContain("101");
    expect(html).toContain(`href="${path}"`);
    expect(html).toContain(`href="${path}?page=2"`);
    expect(html).toContain('aria-label="3페이지 중 2페이지"');
    expect(html).not.toContain("<details");
  });
  it.each(["-1", "abc", "1.5", "2147483648", "9007199254740992"])(
    `${path} normalizes invalid page %s`,
    async (page) => {
      getPage.mockResolvedValue({
        kind: "ok",
        data: { items: [], page: 0, size, totalElements: 0, totalPages: 0 },
      });
      await route({ searchParams: Promise.resolve({ page }) });
      expect(getPage).toHaveBeenCalledWith(0, size, undefined, undefined, "JOURNAL");
    }
  );
  it(`${path} offers recovery for an out-of-range page`, async () => {
    getPage.mockResolvedValue({
      kind: "ok",
      data: { items: [], page: 9, size, totalElements: 1, totalPages: 1 },
    });
    const html = renderToStaticMarkup(
      await route({ searchParams: Promise.resolve({ page: "9" }) })
    );
    expect(html).toContain("첫 페이지로");
    expect(html).not.toContain("No public notes yet");
    expect(html).not.toContain("10 / 1 페이지");
  });
  it(`${path} distinguishes failure from empty collection`, async () => {
    getPage.mockResolvedValue({ kind: "unavailable" });
    const failed = renderToStaticMarkup(
      await route({ searchParams: Promise.resolve({ page: "1" }) })
    );
    expect(failed).toContain('role="alert"');
    expect(failed).toContain(`href="${path}?page=1"`);
    expect(failed).not.toContain("No public notes yet");
    getPage.mockResolvedValue({
      kind: "ok",
      data: { items: [], page: 0, size, totalElements: 0, totalPages: 0 },
    });
    const empty = renderToStaticMarkup(await route({ searchParams: Promise.resolve({}) }));
    expect(empty).toContain(
      path === "/library" ? "콘텐츠 준비 중" : "아직 공개된 지식 글이 없습니다."
    );
    expect(empty).not.toContain('role="alert"');
  });
}
it("home includes the latest single note in recent work without a duplicate feature", async () => {
  getPage.mockResolvedValue({
    kind: "ok",
    data: { items: [item], page: 0, size: 7, totalElements: 1, totalPages: 1 },
  });
  const html = renderToStaticMarkup(await Home({ searchParams: Promise.resolve({}) }));
  expect(html).toContain("Reviewed note");
  expect(html).not.toContain("FROM THE LIBRARY");
  expect(html).not.toContain("featured-heading");
  expect((html.match(/Reviewed note/g) || []).length).toBe(1);
  expect(html).not.toContain("No public notes yet");
});
it("home shows a recoverable failure without an empty state", async () => {
  getPage.mockResolvedValue({ kind: "unavailable" });
  const html = renderToStaticMarkup(await Home({ searchParams: Promise.resolve({}) }));
  expect(html).toContain('role="alert"');
  expect(html).toContain("다시 시도");
  expect(html).not.toContain("No public notes yet");
});

it("does not claim preparation when a positive public total has an empty first page", async () => {
  getPage.mockResolvedValue({
    kind: "ok",
    data: { items: [], page: 0, size: 24, totalElements: 1, totalPages: 1 },
  });
  const html = renderToStaticMarkup(await LibraryPage({ searchParams: Promise.resolve({}) }));
  expect(html).not.toContain("콘텐츠 준비 중");
  expect(html).toContain("목록에 표시할 글이 없습니다");
  expect(html).toContain("다시 시도");
});

it.each([["/library", LibraryPage, 24]] as const)(
  "%s preserves category and keyword in pagination, article return and cross-view links",
  async (path, route, size) => {
    getPage.mockResolvedValue({
      kind: "ok",
      data: { items: [item], page: 1, size, totalElements: 101, totalPages: 3 },
    });
    const html = renderToStaticMarkup(
      await route({ searchParams: Promise.resolve({ tag: "홈랩", q: "서버", page: "1" }) })
    );
    expect(getPage).toHaveBeenCalledWith(1, size, "서버", "홈랩", "JOURNAL");
    expect(html).toContain("tag=%ED%99%88%EB%9E%A9");
    expect(html).toContain("q=%EC%84%9C%EB%B2%84");
    expect(html).toContain("page=2");
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&"));
    const article = hrefs.find((h) => h.startsWith("/knowledge/"));
    expect(new URL(article!, "https://test.invalid").searchParams.get("returnTo")).toBe(
      path + "?q=%EC%84%9C%EB%B2%84&tag=%ED%99%88%EB%9E%A9&page=1"
    );
  }
);
it.each([LibraryPage])(
  "rejects invalid filters without calling the document API",
  async (route) => {
    const html = renderToStaticMarkup(
      await route({ searchParams: Promise.resolve({ tag: "x".repeat(49) }) })
    );
    expect(getPage).not.toHaveBeenCalled();
    expect(html).toContain('role="alert"');
  }
);
it.each([LibraryPage])("distinguishes zero matches from unpublished content", async (route) => {
  getPage.mockResolvedValue({
    kind: "ok",
    data: { items: [], page: 0, size: 24, totalElements: 0, totalPages: 0 },
  });
  const html = renderToStaticMarkup(
    await route({ searchParams: Promise.resolve({ tag: "unknown" }) })
  );
  expect(html).toContain("이 조건에 맞는 글이 없습니다");
  expect(html).not.toContain("콘텐츠 준비 중");
});

it("groups topics with counts and preserves the topic through pagination and article return", async () => {
  vi.mocked(getPublicTopicPage).mockResolvedValue({
    kind: "ok",
    data: { items: [item], page: 1, size: 24, totalElements: 27, totalPages: 2 },
  });
  const html = renderToStaticMarkup(
    await LibraryPage({ searchParams: Promise.resolve({ topic: "web-network", page: "1" }) })
  );
  expect(getPublicTopicPage).toHaveBeenCalledWith(
    "web-network",
    1,
    24,
    undefined,
    undefined,
    "JOURNAL"
  );
  expect(getPage).not.toHaveBeenCalled();
  expect(html).toContain("웹·네트워크의 글");
  expect(html).toContain(">27</small>");
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&"));
  expect(
    new URL(
      hrefs.find((h) => h.startsWith("/knowledge/"))!,
      "https://test.invalid"
    ).searchParams.get("returnTo")
  ).toBe("/library?topic=web-network&page=1");
});
it("does not report zero topic counts when their query fails", async () => {
  vi.mocked(getPublicTopics).mockResolvedValueOnce({ kind: "unavailable" });
  getPage.mockResolvedValue({
    kind: "ok",
    data: { items: [item], page: 0, size: 24, totalElements: 1, totalPages: 1 },
  });
  const html = renderToStaticMarkup(await LibraryPage({ searchParams: Promise.resolve({}) }));
  expect(html).toContain("주제와 글 수를 불러오지 못했습니다");
  expect(html).not.toContain("이 주제의 글 읽기 · 0편");
  expect(html).toContain("Reviewed note");
});

it.each([undefined, "JOURNAL", "DICTIONARY", ["DICTIONARY", "JOURNAL"]])(
  "keeps Library Journal-only even for legacy section %s",
  async (section) => {
    getPage.mockResolvedValue({
      kind: "ok",
      data: { items: [item], page: 0, size: 24, totalElements: 1, totalPages: 1 },
    });
    const html = renderToStaticMarkup(
      await LibraryPage({ searchParams: Promise.resolve({ section }) })
    );
    expect(getPage).toHaveBeenCalledWith(0, 24, undefined, undefined, "JOURNAL");
    expect(getPublicTopics).toHaveBeenCalledWith("JOURNAL");
    expect(html).not.toContain('aria-label="글 성격"');
    expect(html).not.toContain("section=");
    expect(html).not.toContain('name="section"');
  }
);
