import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

test("desktop next reading separates concepts and journals, folds references and preserves explicit series", async ({
  page,
  browser,
}) => {
  await login(page);
  const api = page.request;
  const owner = await (await api.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const fresh = async (id: string) => (await api.get(`/api/workspace/documents/${id}`)).json();
  const publish = async (id: string, slug: string) => {
    let d = await fresh(id);
    let r = await api.post(`/api/workspace/documents/${id}/review`, {
      headers,
      data: { expectedRevisionNumber: d.currentRevisionNumber },
    });
    expect(r.status()).toBe(200);
    d = await r.json();
    r = await api.post(`/api/workspace/documents/${id}/publish`, {
      headers,
      data: { expectedRevisionNumber: d.currentRevisionNumber, slug, visibility: "PUBLIC" },
    });
    expect(r.status()).toBe(200);
    return r.json();
  };
  const create = async (title: string, slug: string, articleSection = "JOURNAL") => {
    const r = await api.post("/api/workspace/documents", {
      headers,
      data: {
        type: "KNOWLEDGE",
        articleSection,
        title,
        summary: "관련 개념과 선택을 설명하는 합성 소개입니다.",
        contentMarkdown: "## 읽기\n\n[개념 본문 링크](/knowledge/next-reading-concept)",
        knowledgeMaturity: "SEED",
      },
    });
    expect(r.status()).toBe(201);
    const d = await r.json();
    return publish(d.id, slug);
  };
  const concept = await create("합성 개념 사전", "next-reading-concept", "DICTIONARY");
  const story = await create("합성 관련 저널", "next-reading-story");
  const next = await create("합성 시리즈 다음 글", "next-reading-next");
  const source = await create("합성 시작 글", "next-reading-source");
  for (const [from, targets] of [
    [source, [concept.id, story.id, next.id]],
    [concept, [source.id]],
  ] as const) {
    const d = await fresh(from.id);
    const r = await api.put(`/api/workspace/documents/${from.id}/related`, {
      headers,
      data: { expectedRevisionNumber: d.currentRevisionNumber, targetDocumentIds: targets },
    });
    expect(r.status()).toBe(200);
    await publish(from.id, from.slug);
  }
  const pathResponse = await api.post("/api/workspace/reading-paths", {
    headers,
    data: {
      title: "합성 독서 시리즈",
      introduction: "다음 글로 이어 읽기",
      audience: "테스트 독자",
      documentIds: [source.id, next.id],
    },
  });
  expect(pathResponse.status()).toBe(201);
  const path = await pathResponse.json();
  expect(
    (
      await api.post(`/api/workspace/reading-paths/${path.id}/publish`, {
        headers,
        data: { expectedRevisionNumber: path.currentRevisionNumber, slug: "next-reading-series" },
      })
    ).status()
  ).toBe(200);
  const before = await (await api.get(`/api/public/documents/${source.slug}`)).json();
  const relatedBefore = await (
    await api.get(`/api/public/documents/${source.slug}/related`)
  ).json();
  const context = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    javaScriptEnabled: false,
    viewport: { width: 1440, height: 1000 },
  });
  try {
    const reader = await context.newPage();
    await reader.goto(`/knowledge/${source.slug}`);
    await expect(
      reader
        .getByRole("region", { name: "다음 읽기" })
        .getByRole("link", { name: next.title, exact: true })
    ).toBeVisible();
    const params = new URLSearchParams({
      readingPath: "next-reading-series",
      returnTo: "/search?q=합성&page=1",
    });
    await reader.goto(`/knowledge/${source.slug}?${params}`);
    const choices = reader.getByRole("region", { name: "다음 읽기" });
    await expect(choices.getByRole("link")).toHaveCount(2);
    await expect(choices.getByRole("link", { name: next.title, exact: true })).toHaveCount(0);
    await expect(reader.locator("[data-rendering-policy] a").first()).toHaveAttribute(
      "href",
      "/knowledge/next-reading-concept"
    );
    const references = reader
      .locator("details")
      .filter({ has: reader.locator("summary", { hasText: "참조 관계 보기" }) });
    await expect(references).not.toHaveAttribute("open");
    await expect(references.getByRole("link", { name: concept.title, exact: true })).toBeHidden();
    await references.locator("summary").focus();
    await reader.keyboard.press("Enter");
    await expect(references.getByRole("link", { name: concept.title, exact: true })).toBeVisible();
    await references.locator("summary").press("Enter");
    for (const width of [1440, 1024, 390]) {
      await reader.setViewportSize({ width, height: 1000 });
      const a = await choices.getByRole("navigation", { name: "관련 개념" }).boundingBox();
      const b = await choices.getByRole("navigation", { name: "함께 읽을 저널" }).boundingBox();
      if (width > 1000) {
        expect(Math.abs(a!.y - b!.y)).toBeLessThan(2);
        expect(b!.x).toBeGreaterThan(a!.x);
      } else expect(b!.y).toBeGreaterThan(a!.y);
      expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true
      );
    }
    await reader.setViewportSize({ width: 1440, height: 1000 });
    await choices.scrollIntoViewIfNeeded();
    await reader.screenshot({ path: "test-results/next-reading-desktop.png" });
    const back = reader.locator("main footer").getByRole("link");
    await expect(back).toHaveText("← 검색 결과로 돌아가기");
    await expect(back).toHaveAttribute(
      "href",
      `/search?${new URLSearchParams({ q: "합성", page: "1" })}`
    );
    await reader.getByRole("link", { name: `다음: ${next.title}`, exact: false }).click();
    await expect(reader).toHaveURL(/next-reading-next\?readingPath=next-reading-series$/);
    expect(await (await api.get(`/api/public/documents/${source.slug}`)).json()).toEqual(before);
    expect(await (await api.get(`/api/public/documents/${source.slug}/related`)).json()).toEqual(
      relatedBefore
    );
  } finally {
    await context.close();
  }
});
