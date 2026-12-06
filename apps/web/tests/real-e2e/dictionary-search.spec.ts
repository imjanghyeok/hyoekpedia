import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

test("Dictionary aliases and exact Index titles preserve public boundaries and no-JS mobile return context", async ({
  page,
  browser,
}) => {
  await login(page);
  const api = page.request;
  const owner = await (await api.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const ids: string[] = [];
  const fresh = async (id: string) => (await api.get(`/api/workspace/documents/${id}`)).json();
  const command = async (id: string, action: string, extra: Record<string, unknown> = {}) => {
    const d = await fresh(id);
    const response = await api.post(`/api/workspace/documents/${id}/${action}`, {
      headers,
      data: { expectedRevisionNumber: d.currentRevisionNumber, ...extra },
    });
    expect(response.status()).toBe(200);
    return response.json();
  };
  const create = async (
    title: string,
    section = "DICTIONARY",
    visibility?: string,
    tag?: string
  ) => {
    const response = await api.post("/api/workspace/documents", {
      headers,
      data: {
        type: "KNOWLEDGE",
        title,
        articleSection: section,
        summary: "사전 탐색 합성 소개",
        contentMarkdown: "개념의 원리와 예시를 설명합니다.",
        knowledgeMaturity: "SEED",
      },
    });
    expect(response.status()).toBe(201);
    let d = await response.json();
    ids.push(d.id);
    if (tag) {
      const r = await api.put(`/api/workspace/documents/${d.id}/tags`, {
        headers,
        data: { expectedRevisionNumber: d.currentRevisionNumber, tags: [tag] },
      });
      expect(r.status()).toBe(200);
      d = (await r.json()).document;
    }
    const slug = `dictionary-search-${ids.length}`;
    if (visibility) {
      await command(d.id, "review");
      await command(d.id, "publish", { slug, visibility });
    }
    return { id: d.id, slug };
  };
  const context = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  try {
    const dns = await create("DNS", "DICTIONARY", "PUBLIC", "DNS");
    await create("TLS", "DICTIONARY", "PUBLIC", "DNS");
    await create("DNS 장애 해결", "JOURNAL", "PUBLIC", "DNS");
    await create("인증", "DICTIONARY", "PUBLIC");
    await create("인가", "DICTIONARY", "PUBLIC");
    await create("비공개검색표식", "DICTIONARY");
    for (let i = 0; i < 25; i++)
      await create(`페이지검증 ${String(i).padStart(2, "0")}`, "DICTIONARY", "PUBLIC");
    const before = await (await api.get(`/api/public/documents/${dns.slug}`)).json();
    const d = await fresh(dns.id);
    expect(
      (
        await api.put(`/api/workspace/documents/${dns.id}`, {
          headers,
          data: {
            expectedRevisionNumber: d.currentRevisionNumber,
            title: "WORKING PRIVATE TITLE",
            lifecycle: d.lifecycle,
            summary: d.summary,
            contentMarkdown: d.contentMarkdown,
            knowledgeMaturity: d.knowledgeMaturity,
            articleSection: d.articleSection,
          },
        })
      ).status()
    ).toBe(200);
    const tab = await context.newPage();
    await tab.goto("/dictionary");
    await tab.getByLabel("표제어·별칭", { exact: true }).fill("도메인");
    await tab.getByRole("button", { name: "사전 찾기", exact: true }).click();
    await expect(tab.locator("main h3")).toHaveCount(1);
    await expect(tab.getByText("별칭 일치 · 도메인 네임 시스템", { exact: true })).toBeVisible();
    await tab.getByRole("link", { name: "DNS", exact: true }).click();
    await expect(
      tab.getByRole("navigation", { name: "읽던 목록" }).getByRole("link")
    ).toHaveAttribute("href", `/dictionary?${new URLSearchParams({ q: "도메인" })}`);
    await tab.getByRole("navigation", { name: "읽던 목록" }).getByRole("link").click();
    await expect(tab.getByLabel("표제어·별칭")).toHaveValue("도메인");
    for (const q of ["인증", "인가"]) {
      await tab.goto(`/dictionary?${new URLSearchParams({ q })}`);
      await expect(tab.locator("main h3")).toHaveText(q);
    }
    for (const q of ["없는용어", "비공개검색표식", "WORKING PRIVATE TITLE"]) {
      await tab.goto(`/dictionary?${new URLSearchParams({ q })}`);
      await expect(tab.getByText("이 표제어·별칭에 맞는 공개 사전이 없습니다.")).toBeVisible();
    }
    await tab.goto(`/dictionary?${new URLSearchParams({ q: "페이지검증" })}`);
    await expect(tab.locator("main h3")).toHaveCount(24);
    await tab.getByRole("link", { name: "다음 페이지 →", exact: true }).click();
    await expect(tab.locator("main h3")).toHaveCount(1);
    await tab.locator("main h3 a").click();
    await expect(
      tab.getByRole("navigation", { name: "읽던 목록" }).getByRole("link")
    ).toHaveAttribute("href", /page=1$/);
    await tab.goto("/index?keyword=domain&term=dns#term-articles");
    await expect(tab.locator("main h3 a").first()).toHaveText("DNS");
    await expect(tab.getByText("표제어 일치 · DNS", { exact: true })).toBeVisible();
    await expect(tab.getByText("관련 키워드 · DNS", { exact: true }).first()).toBeVisible();
    expect(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const after = await (await api.get(`/api/public/documents/${dns.slug}`)).json();
    expect(after.slug).toBe(before.slug);
    expect(after.publishedAt).toBe(before.publishedAt);
    expect(after.title).toBe("DNS");
  } finally {
    await context.close();
    for (const id of ids) {
      const d = await fresh(id);
      if (d.lifecycle === "PUBLISHED") await command(id, "unpublish");
      await command(id, "archive");
    }
  }
});
