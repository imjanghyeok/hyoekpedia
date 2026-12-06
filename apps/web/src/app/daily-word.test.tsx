import { beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("@/lib/public-server", () => ({ getPublicKnowledgePage: vi.fn() }));
vi.mock("./public-link", () => ({
  PublicLink: ({ children, ...props }: import("react").AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a {...props}>{children}</a>
  ),
}));
import { getPublicKnowledgePage } from "@/lib/public-server";
import { DailyWord } from "./daily-word";
import { dailyWordSlot } from "./daily-word-selection";
const read = vi.mocked(getPublicKnowledgePage);
const word: import("./public-types").PublicKnowledgeSummary = {
  title: "DNS",
  slug: "dns",
  summary: "도메인 이름으로 서버의 주소를 찾는 시스템입니다.",
  articleSection: "DICTIONARY",
  knowledgeMaturity: "SEED",
  publishedAt: "2026-10-27T00:00:00Z",
  updatedAt: "2026-10-27T00:00:00Z",
};
const page = (total: number, size = 60, index = 0, items = [word]) => ({
  kind: "ok" as const,
  data: { page: index, size, totalElements: total, totalPages: Math.ceil(total / size), items },
});
beforeEach(() => vi.resetAllMocks());
it("rotates at Korean midnight independently of host timezone and includes every page", () => {
  const before = new Date("2026-10-26T14:59:59Z"),
    after = new Date("2026-10-26T15:00:00Z");
  expect(dailyWordSlot(61, 60, before)?.date).toBe("2026-10-26");
  expect(dailyWordSlot(61, 60, after)?.date).toBe("2026-10-27");
  expect(dailyWordSlot(61, 60, after)).toEqual(
    dailyWordSlot(61, 60, new Date("2026-10-27T14:59:59Z"))
  );
  const slots = Array.from({ length: 61 }, (_, i) =>
    dailyWordSlot(61, 60, new Date(after.valueOf() + i * 86400000))!
  );
  expect(new Set(slots.map((s) => s.page * 60 + s.offset)).size).toBe(61);
  expect(slots.some((s) => s.page === 1)).toBe(true);
});
it("shows a published Dictionary article and its saved summary with a direct safe link", async () => {
  read.mockResolvedValue(page(1));
  const html = renderToStaticMarkup(await DailyWord({ now: new Date("2026-10-26T15:00:00Z") }));
  expect(html).toContain("오늘의 단어");
  expect(html).toContain("DNS");
  expect(html).toContain(word.summary);
  expect(html).toContain('href="/knowledge/dns"');
  expect(html).toContain("2026.10.27");
  expect(read).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledWith(0, 60, undefined, undefined, "DICTIONARY");
});
it("keeps a visible status when Dictionary articles are absent, failed or ineligible", async () => {
  for (const response of [
    { kind: "unavailable" } as const,
    page(0),
    page(1, 60, 0, []),
    page(1, 60, 0, [{ ...word, articleSection: "JOURNAL" }]),
    page(1, 60, 0, [{ ...word, articleSection: undefined }]),
  ]) {
    read.mockResolvedValue(response);
    const html = renderToStaticMarkup(await DailyWord());
    expect(html).toContain("오늘의 단어");
    expect(html).toContain('role="status"');
    expect(html).not.toContain('href="/knowledge/');
  }
  expect(dailyWordSlot(-1, 60)).toBeNull();
  expect(dailyWordSlot(1, 0)).toBeNull();
});
it("reads at most two bounded pages and shows status for a changed or failed second page", async () => {
  let now = new Date("2026-01-01T00:00:00Z");
  while (dailyWordSlot(61, 60, now)?.page !== 1) now = new Date(now.valueOf() + 86400000);
  read.mockResolvedValueOnce(page(61)).mockResolvedValueOnce(page(61, 60, 1));
  expect(renderToStaticMarkup(await DailyWord({ now }))).toContain("DNS");
  expect(read).toHaveBeenNthCalledWith(2, 1, 60, undefined, undefined, "DICTIONARY");
  expect(read).toHaveBeenCalledTimes(2);
  read.mockReset();
  read.mockResolvedValueOnce(page(61)).mockResolvedValueOnce(page(60, 60, 1));
  expect(renderToStaticMarkup(await DailyWord({ now }))).toContain('role="status"');
  read.mockReset();
  read.mockResolvedValueOnce(page(61)).mockResolvedValueOnce({ kind: "unavailable" });
  expect(renderToStaticMarkup(await DailyWord({ now }))).toContain('role="status"');
});

it("supports a tagless article without a summary and escapes its title and slug", async () => {
  read.mockResolvedValue(
    page(1, 60, 0, [{ ...word, title: "<DNS>", slug: "dns/a?b", summary: null }])
  );
  const html = renderToStaticMarkup(await DailyWord());
  expect(html).toContain("&lt;DNS&gt;");
  expect(html).toContain('href="/knowledge/dns%2Fa%3Fb"');
  expect(html).toContain("자세히 보기");
  expect(html).not.toContain("wordSummary");
});
