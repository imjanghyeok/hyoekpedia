import { beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("@/lib/public-server", () => ({ getPublicDictionary: vi.fn() }));
vi.mock("../public-shell", () => ({ PublicShell: () => null }));
vi.mock("next/navigation", () => ({ usePathname: () => "/dictionary" }));
import { getPublicDictionary } from "@/lib/public-server";
import DictionaryPage from "./page";
const empty = { items: [], page: 0, size: 24, totalElements: 0, totalPages: 0 };
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getPublicDictionary).mockResolvedValue({ kind: "ok", data: empty });
});
it("keeps alias evidence, paging and return query without changing article URL or first date", async () => {
  vi.mocked(getPublicDictionary).mockResolvedValue({
    kind: "ok",
    data: {
      ...empty,
      totalElements: 25,
      totalPages: 2,
      items: [
        {
          matchedBy: "ALIAS",
          matchedText: "Domain Name System",
          document: {
            title: "DNS",
            slug: "dns",
            summary: "Names to records",
            articleSection: "DICTIONARY",
            knowledgeMaturity: "SEED",
            publishedAt: "2020-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
          },
        },
      ],
    },
  });
  const html = renderToStaticMarkup(
    await DictionaryPage({ searchParams: Promise.resolve({ q: "domain" }) })
  );
  expect(getPublicDictionary).toHaveBeenCalledWith(0, "domain");
  expect(html).toContain("별칭 일치 · Domain Name System");
  expect(html).toContain("q=domain&amp;page=1");
  expect(html).toContain("/knowledge/dns?returnTo=%2Fdictionary%3Fq%3Ddomain");
  expect(html).toContain("2020-01-01");
});
it("distinguishes no match, out of range and server error with recovery", async () => {
  expect(
    renderToStaticMarkup(await DictionaryPage({ searchParams: Promise.resolve({ q: "unknown" }) }))
  ).toContain("맞는 공개 사전이 없습니다");
  vi.mocked(getPublicDictionary).mockResolvedValue({ kind: "ok", data: { ...empty, page: 99 } });
  expect(
    renderToStaticMarkup(
      await DictionaryPage({ searchParams: Promise.resolve({ q: "unknown", page: "99" }) })
    )
  ).toContain("첫 페이지로");
  vi.mocked(getPublicDictionary).mockResolvedValue({ kind: "unavailable" });
  const html = renderToStaticMarkup(
    await DictionaryPage({ searchParams: Promise.resolve({ q: "DNS", page: "1" }) })
  );
  expect(html).toContain('role="alert"');
  expect(html).toContain("다시 시도");
  expect(html).toContain("q=DNS&amp;page=1");
});
it.each(["x".repeat(121), "\nsecret", "a\0b"])(
  "rejects invalid query before API read",
  async (q) => {
    expect(
      renderToStaticMarkup(await DictionaryPage({ searchParams: Promise.resolve({ q }) }))
    ).toContain('role="alert"');
    expect(getPublicDictionary).not.toHaveBeenCalled();
  }
);
