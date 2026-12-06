import { beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("./public-server", () => ({ getPublicKnowledgePage: vi.fn() }));
vi.mock("./server-api", () => ({ publicSiteOrigin: () => "https://blog.owner.dev" }));
import { getPublicKnowledgePage } from "./public-server";
import { GET as rss } from "../app/rss.xml/route";
import { GET as sitemap } from "../app/sitemap.xml/route";
import { GET as robots } from "../app/robots.txt/route";
const load = vi.mocked(getPublicKnowledgePage);
beforeEach(() => {
  vi.clearAllMocks();
});
for (const [name, route] of [
  ["rss", rss],
  ["sitemap", sitemap],
] as const) {
  it(`${name} refetches public discovery and never caches removed entries`, async () => {
    const item = {
      title: "Published",
      slug: "published",
      summary: null,
      knowledgeMaturity: "VERIFIED" as const,
      publishedAt: "2026-09-19T10:00:00Z",
      updatedAt: "2026-09-19T10:00:00Z",
    };
    load.mockResolvedValueOnce({
      kind: "ok",
      data: { items: [item], page: 0, size: 100, totalElements: 1, totalPages: 1 },
    });
    const response = await route();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toContain("/knowledge/published");
    load.mockResolvedValueOnce({
      kind: "ok",
      data: { items: [], page: 0, size: 100, totalElements: 0, totalPages: 0 },
    });
    expect(await (await route()).text()).not.toContain("/knowledge/published");
  });
  it(`${name} returns non-cacheable 503 when discovery fails or JSON parsing throws`, async () => {
    load.mockResolvedValueOnce({ kind: "unavailable" });
    expect((await route()).status).toBe(503);
    load.mockRejectedValueOnce(new Error("sensitive-upstream-body"));
    const response = await route();
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).not.toContain("sensitive-upstream-body");
  });
}
it("robots advertises configured-origin sitemap and denies Workspace crawling", async () => {
  const body = await robots().text();
  expect(body).toContain("Disallow: /workspace");
  expect(body).toContain("Sitemap: https://blog.owner.dev/sitemap.xml");
});
