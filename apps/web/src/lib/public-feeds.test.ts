import { expect, it, vi } from "vitest";
import { discoveryDocuments, rssXml, sitemapXml, xmlText } from "./public-feeds";
import type { PublicKnowledgeSummary } from "../app/public-types";
const article: PublicKnowledgeSummary = {
  title: '코드 <&> "공개"',
  slug: "public-note",
  summary: "A & B",
  knowledgeMaturity: "VERIFIED",
  publishedAt: "2026-09-19T10:00:00Z",
  updatedAt: "2026-09-25T10:00:00Z",
};
const page = (items: PublicKnowledgeSummary[], number = 0, pages = 1) => ({
  kind: "ok" as const,
  data: { items, page: number, size: 100, totalElements: items.length, totalPages: pages },
});
it("escapes XML and removes invalid XML control characters", () => {
  expect(xmlText("<&>\"'\u0001")).toBe("&lt;&amp;&gt;&quot;&apos;");
  const rss = rssXml("https://blog.owner.dev", [article]);
  expect(rss).toContain("코드 &lt;&amp;&gt; &quot;공개&quot;");
  expect(rss).toContain("A &amp; B");
  expect(rss).toContain("https://blog.owner.dev/knowledge/public-note");
  expect(rss).not.toContain("undefined");
});
it("enumerates pages, deduplicates shifting boundaries, and separates latest RSS", async () => {
  const load = vi
    .fn()
    .mockResolvedValueOnce(page([article], 0, 2))
    .mockResolvedValueOnce(page([article], 1, 2));
  expect(await discoveryDocuments(load)).toEqual([article]);
  expect(load).toHaveBeenNthCalledWith(2, 1, 100);
  const latest = vi.fn().mockResolvedValue(page([article], 0, 4));
  await discoveryDocuments(latest, true);
  expect(latest).toHaveBeenCalledTimes(1);
});
it("rejects partial results after upstream failure", async () => {
  const load = vi
    .fn()
    .mockResolvedValueOnce(page([article], 0, 2))
    .mockResolvedValueOnce({ kind: "unavailable" });
  await expect(discoveryDocuments(load)).rejects.toThrow("unavailable");
});
it("rejects malformed upstream and over-capacity sitemap without looping", async () => {
  for (const data of [
    { ...page([article]).data, page: 1 },
    { ...page([article]).data, totalElements: 50001 },
    { ...page([article]).data, items: [{ ...article, slug: "../../workspace" }] },
    { ...page([article]).data, items: [{ ...article, publishedAt: "bad" }] },
  ]) {
    await expect(discoveryDocuments(async () => ({ kind: "ok", data }))).rejects.toThrow();
  }
});
it("renders empty and public-only sitemap using summary modification time", () => {
  const xml = sitemapXml("https://blog.owner.dev", [article]);
  expect(xml).toContain("2026-09-25T10:00:00.000Z");
  expect(xml).not.toContain("/workspace");
  expect(xml).toContain("/main");
  expect(xml).toContain("/journal");
  expect(xml).toContain("/about");
  expect(sitemapXml("https://blog.owner.dev", [])).not.toContain("/knowledge/");
});
it("reserves static URLs within the 50,000 sitemap limit while RSS stays bounded", async () => {
  const load = vi.fn(async (number: number) => ({
    kind: "ok" as const,
    data: {
      items: Array.from({ length: number === 499 ? 89 : 100 }, (_, index) => ({
        ...article,
        slug: `note-${number * 100 + index}`,
      })),
      page: number,
      size: 100,
      totalElements: 49989,
      totalPages: 500,
    },
  }));
  const documents = await discoveryDocuments(load);
  expect(documents).toHaveLength(49989);
  expect(sitemapXml("https://blog.owner.dev", documents).match(/<url>/g)).toHaveLength(50000);
  const tooLarge = vi.fn(async () => ({
    kind: "ok" as const,
    data: {
      items: [article],
      page: 0,
      size: 100,
      totalElements: 49998,
      totalPages: 500,
    },
  }));
  await expect(discoveryDocuments(tooLarge)).rejects.toThrow();
  expect(await discoveryDocuments(tooLarge, true)).toEqual([article]);
});
it("rejects an oversized union when publication changes between pages", async () => {
  const load = async (number: number) => ({
    kind: "ok" as const,
    data: {
      items: Array.from({ length: 100 }, (_, index) => ({
        ...article,
        slug: `note-${number * 100 + index}`,
      })),
      page: number,
      size: 100,
      totalElements: 49989,
      totalPages: 500,
    },
  });
  await expect(discoveryDocuments(load)).rejects.toThrow("during pagination");
});
