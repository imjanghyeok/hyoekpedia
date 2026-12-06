import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

// Runs first against the isolated empty database; cleanup archives every synthetic document.
test("daily word selects tagless public Dictionary articles and excludes Journal and hidden snapshots", async ({
  page,
  browser,
}) => {
  await login(page);
  const api = page.request,
    owner = await (await api.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const ids: string[] = [];
  const reader = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  const view = await reader.newPage();
  const fresh = async (id: string) => (await api.get(`/api/workspace/documents/${id}`)).json();
  const command = async (id: string, action: string, extra: Record<string, unknown> = {}) => {
    const d = await fresh(id);
    const r = await api.post(`/api/workspace/documents/${id}/${action}`, {
      headers,
      data: { expectedRevisionNumber: d.currentRevisionNumber, ...extra },
    });
    expect(r.status()).toBe(200);
    return r.json();
  };
  try {
    await view.goto("/main");
    await expect(
      view.getByRole("region", { name: "오늘의 단어", exact: true }).getByRole("status")
    ).toContainText("공개된 사전 글");
    const create = async (
      title: string,
      articleSection: "JOURNAL" | "DICTIONARY",
      visibility?: string
    ) => {
      const r = await api.post("/api/workspace/documents", {
        headers,
        data: {
          type: "KNOWLEDGE",
          articleSection,
          title,
          summary: "저장된 합성 설명입니다.",
          contentMarkdown: "합성 미리보기 본문입니다.",
          knowledgeMaturity: "SEED",
        },
      });
      expect(r.status()).toBe(201);
      const d = await r.json();
      ids.push(d.id);
      const slug = `daily-word-${ids.length}-${Date.now()}`;
      if (visibility) {
        await command(d.id, "publish", { slug, visibility });
      }
      return { id: d.id, slug };
    };
    const journal = await create("공개 Journal 예시", "JOURNAL", "PUBLIC");
    await create("미발행 Dictionary 예시", "DICTIONARY");
    const privateDraft = await create("PRIVATE Dictionary 예시", "DICTIONARY");
    expect((await fresh(privateDraft.id)).visibility).toBe("PRIVATE");
    await view.reload();
    await expect(
      view.getByRole("region", { name: "오늘의 단어", exact: true }).getByRole("status")
    ).toContainText("공개된 사전 글");
    const title = "DNS 합성 사전 단어";
    const d = await create(title, "DICTIONARY", "PUBLIC");
    await view.reload();
    const word = view.getByRole("region", { name: "오늘의 단어", exact: true });
    await expect(word).toBeVisible();
    await expect(word.getByRole("link", { name: title, exact: true })).toHaveAttribute(
      "href",
      `/knowledge/${d.slug}`
    );
    await expect(word.getByText("저장된 합성 설명입니다.", { exact: true })).toBeVisible();
    const filtered = await (
      await view.request.get("/api/public/documents?section=DICTIONARY")
    ).json();
    expect(filtered.totalElements).toBe(1);
    expect(filtered.items[0].slug).toBe(d.slug);
    await expect(view.getByText("오늘의 개념", { exact: true })).toHaveCount(0);
    const recent = view.getByRole("region", { name: "최근 작업", exact: true });
    await expect(recent.getByRole("link", { name: title, exact: true })).toHaveCount(1);
    await expect(view.getByText("FROM THE LIBRARY", { exact: true })).toHaveCount(0);
    await expect(view.locator("#featured-heading")).toHaveCount(0);
    // Saving the public article updates its activity while preserving its publication date.
    const original = await fresh(journal.id);
    const saved = await api.put(`/api/workspace/documents/${journal.id}`, {
      headers,
      data: {
        expectedRevisionNumber: original.currentRevisionNumber,
        title: original.title,
        summary: original.summary,
        contentMarkdown: "수정된 합성 본문",
        lifecycle: "PUBLISHED",
        knowledgeMaturity: "SEED",
        articleSection: "JOURNAL",
      },
    });
    expect(saved.status()).toBe(200);
    await view.reload();
    await expect(recent.locator("li").first().getByRole("link")).toHaveAttribute(
      "href",
      `/knowledge/${journal.slug}`
    );
    await expect(recent.locator("li").first().locator("time")).toContainText("수정");
    expect((await fresh(journal.id)).publishedAt).toBe(original.publishedAt);
    const date = await word.locator("time").getAttribute("datetime");
    await view.reload();
    await expect(word.locator("time")).toHaveAttribute("datetime", date!);
    await word.getByRole("link", { name: "자세히 보기 ↗", exact: true }).click();
    await expect(view).toHaveURL(new RegExp(`/knowledge/${d.slug}$`));
    await expect(view.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await view.setViewportSize({ width: 390, height: 844 });
    await view.goto("/main");
    expect(await view.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    // Only the Journal belongs in the constellation; Dictionary remains in today’s word.
    await expect(view.locator("[data-star]")).toHaveCount(1);
    await expect(view.getByRole("region", { name: "잠깐, 놀다 갈까요?" })).toBeVisible();
    for (let index = 0; index < 4; index++)
      await create(`추가 Journal ${index}`, "JOURNAL", "PUBLIC");
    await view.reload();
    await expect(recent.locator("li:visible")).toHaveCount(4);
    await view.setViewportSize({ width: 1440, height: 900 });
    await expect(recent.locator("li:visible")).toHaveCount(6);
    await command(d.id, "unpublish");
    await view.reload();
    await expect(word.getByRole("status")).toContainText("공개된 사전 글");
    await expect(word.getByRole("link", { name: title, exact: true })).toHaveCount(0);
    await expect(recent.getByRole("link", { name: title, exact: true })).toHaveCount(0);
  } finally {
    for (const id of ids) {
      const d = await fresh(id);
      if (d.lifecycle === "PUBLISHED") await command(id, "unpublish");
      await command(id, "archive");
    }
    await reader.close();
  }
});
