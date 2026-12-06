import { beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("@/lib/public-server", () => ({
  getPublicTerms: vi.fn(),
  getPublicTermDocuments: vi.fn(),
  getPublicDictionary: vi.fn(),
  getPublicKnowledgePage: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/index",
  redirect: (path: string) => {
    throw new Error(`REDIRECT ${path}`);
  },
}));
vi.mock("../public-shell", () => ({ PublicShell: () => null }));
import {
  getPublicTerms,
  getPublicTermDocuments,
  getPublicDictionary,
  getPublicKnowledgePage,
} from "@/lib/public-server";
import IndexPage from "./page";
import JournalPage from "../journal/page";
import DictionaryPage from "../dictionary/page";
import { NativeArticles } from "../library/native-articles";
const empty = { items: [], page: 0, size: 24, totalElements: 0, totalPages: 0 };
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getPublicTerms).mockResolvedValue({ kind: "ok", data: empty });
  vi.mocked(getPublicKnowledgePage).mockResolvedValue({ kind: "ok", data: empty });
  vi.mocked(getPublicTermDocuments).mockResolvedValue({ kind: "ok", data: empty });
  vi.mocked(getPublicDictionary).mockResolvedValue({ kind: "ok", data: empty });
});
it.each(["-1", "abc", "1.5", "2147483648", "9007199254740992"])(
  "legacy Index page %s keeps bounded Library compatibility",
  async (page) => {
    await expect(
      IndexPage({ searchParams: Promise.resolve({ page, tag: "홈랩", q: "서버" }) })
    ).rejects.toThrow("REDIRECT /library?q=%EC%84%9C%EB%B2%84&tag=%ED%99%88%EB%9E%A9");
    expect(getPublicTerms).not.toHaveBeenCalled();
  }
);
it("Index preserves eligible aliases, article return, pagination and distinguishes failure", async () => {
  vi.mocked(getPublicTerms).mockResolvedValue({
    kind: "ok",
    data: {
      ...empty,
      items: [
        {
          tag: "dns",
          title: "DNS",
          aliases: ["도메인 네임 시스템"],
          letter: "D",
          documentCount: 2,
        },
      ],
      totalElements: 1,
    },
  });
  vi.mocked(getPublicTermDocuments).mockResolvedValue({
    kind: "ok",
    data: {
      ...empty,
      items: [
        {
          matchedBy: "TAG",
          matchedText: "DNS",
          document: {
            title: "DNS explained",
            slug: "dns-explained",
            summary: null,
            knowledgeMaturity: "SEED",
            publishedAt: "2026-10-01T00:00:00Z",
            updatedAt: "2026-10-01T00:00:00Z",
          },
        },
      ],
      totalElements: 25,
      totalPages: 2,
    },
  });
  const html = renderToStaticMarkup(
    await IndexPage({ searchParams: Promise.resolve({ term: "dns", letter: "D" }) })
  );
  expect(html).toContain("도메인 네임 시스템");
  expect(html).toContain("DNS explained");
  expect(html).toContain("articlePage=1");
  expect(html).toContain("returnTo=");
  vi.mocked(getPublicTerms).mockResolvedValue({ kind: "unavailable" });
  expect(renderToStaticMarkup(await IndexPage({ searchParams: Promise.resolve({}) }))).toContain(
    'role="alert"'
  );
});
it("invalid Index input calls neither terms nor articles", async () => {
  const html = renderToStaticMarkup(
    await IndexPage({ searchParams: Promise.resolve({ term: "x".repeat(49) }) })
  );
  expect(html).toContain('role="alert"');
  expect(getPublicTerms).not.toHaveBeenCalled();
  expect(getPublicKnowledgePage).not.toHaveBeenCalled();
});
it("Dictionary starts honestly empty and only requests Dictionary while native Journal uses distinct paging", async () => {
  const html = renderToStaticMarkup(await NativeArticles({ section: "DICTIONARY", page: 0 }));
  expect(html).toContain("아직 Dictionary 글이 없습니다");
  expect(getPublicKnowledgePage).toHaveBeenCalledWith(0, 24, undefined, undefined, "DICTIONARY");
  const dictionary = await DictionaryPage({ searchParams: Promise.resolve({}) });
  expect(renderToStaticMarkup(dictionary)).toContain("아직 Dictionary 글이 없습니다");
  expect(getPublicDictionary).toHaveBeenCalledWith(0, "");
  const journal = await JournalPage({ searchParams: Promise.resolve({ articlePage: "2" }) });
  expect(journal.props.page).toBe(2);
});

it("filters eligible term names and aliases on the server and puts compact articles before the index", async () => {
  vi.mocked(getPublicTermDocuments).mockResolvedValue({
    kind: "ok",
    data: {
      ...empty,
      items: [
        {
          matchedBy: "TITLE",
          matchedText: "Published result",
          document: {
            title: "Published result",
            slug: "result",
            summary: "Should not repeat a tall summary card",
            knowledgeMaturity: "SEED",
            publishedAt: "2026-10-01T00:00:00Z",
            updatedAt: "2026-10-01T00:00:00Z",
          },
        },
      ],
      totalElements: 1,
      totalPages: 1,
    },
  });
  const html = renderToStaticMarkup(
    await IndexPage({ searchParams: Promise.resolve({ keyword: "domain", term: "dns" }) })
  );
  expect(getPublicTerms).toHaveBeenCalledWith(0, undefined, "domain");
  expect(html.indexOf('id="term-articles"')).toBeLessThan(html.indexOf('id="terms-heading"'));
  expect(html).not.toContain("Should not repeat a tall summary card");
  expect(html).toContain("%23term-articles");
});

it("Index relates Journal and Dictionary without a section filter", async () => {
  const base = {
    summary: null,
    knowledgeMaturity: "SEED" as const,
    publishedAt: "2026-10-01T00:00:00Z",
    updatedAt: "2026-10-01T00:00:00Z",
  };
  vi.mocked(getPublicTermDocuments).mockResolvedValue({
    kind: "ok",
    data: {
      ...empty,
      items: [
        {
          matchedBy: "TAG",
          matchedText: "DNS",
          document: { ...base, title: "DNS incident", slug: "incident", articleSection: "JOURNAL" },
        },
        {
          matchedBy: "TITLE",
          matchedText: "DNS",
          document: {
            ...base,
            title: "DNS definition",
            slug: "definition",
            articleSection: "DICTIONARY",
          },
        },
      ],
      totalElements: 2,
      totalPages: 1,
    },
  });
  const html = renderToStaticMarkup(
    await IndexPage({ searchParams: Promise.resolve({ term: "dns" }) })
  );
  expect(getPublicTermDocuments).toHaveBeenCalledWith("dns", 0);
  expect(html).toContain("표제어 일치");
  expect(html).toContain("관련 키워드");
  expect(html).toContain("DNS incident");
  expect(html).toContain("DNS definition");
  expect(html).not.toContain("Library에서 저널 읽기");
});
