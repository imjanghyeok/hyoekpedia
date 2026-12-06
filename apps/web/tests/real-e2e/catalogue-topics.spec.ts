import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

test("Library topics and Index filters use published categories and retain article return context without JavaScript", async ({
  page,
  browser,
}) => {
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  async function create(title: string, tag: string | string[], slug?: string) {
    const response = await page.request.post("/api/workspace/documents", {
      headers,
      data: {
        type: "KNOWLEDGE",
        title,
        summary: "분류 탐색용 합성 소개",
        contentMarkdown: "## 공개 경계\n\n분류된 글의 본문.",
        knowledgeMaturity: "SEED",
      },
    });
    expect(response.status()).toBe(201);
    let d = await response.json();
    const tagged = await page.request.put(`/api/workspace/documents/${d.id}/tags`, {
      headers,
      data: {
        expectedRevisionNumber: d.currentRevisionNumber,
        tags: Array.isArray(tag) ? tag : [tag],
      },
    });
    expect(tagged.status()).toBe(200);
    d = (await tagged.json()).document;
    if (slug) {
      const reviewed = await page.request.post(`/api/workspace/documents/${d.id}/review`, {
        headers,
        data: { expectedRevisionNumber: d.currentRevisionNumber },
      });
      expect(reviewed.status()).toBe(200);
      d = await reviewed.json();
      expect(
        (
          await page.request.post(`/api/workspace/documents/${d.id}/publish`, {
            headers,
            data: { expectedRevisionNumber: d.currentRevisionNumber, slug, visibility: "PUBLIC" },
          })
        ).status()
      ).toBe(200);
    }
    return d;
  }
  await create("카탈로그 공개 네트워크", ["카탈로그분류", "DNS", "HTTP"], "catalogue-network");
  await create("카탈로그 다른 글", "별도분류", "catalogue-other");
  await create("카탈로그 비공개 원고", "카탈로그비공개");
  for (let i = 0; i < 25; i++) {
    await create(`주제페이지 합성 글 ${i}`, ["DNS", "HTTP"], `topic-page-${i}`);
  }
  const catalogue = await (await page.request.get("/api/public/topics")).json();
  const web = catalogue.items.find((topic: { slug: string }) => topic.slug === "web-network");
  const reader = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  try {
    const tab = await reader.newPage();
    await tab.goto("/library");
    const topics = tab.getByRole("navigation", { name: "주제별 글" });
    await expect(topics.getByRole("link")).toHaveCount(9);
    const webLink = topics.getByRole("link", {
      name: new RegExp(`웹·네트워크.*${web.documentCount}`),
    });
    await expect(webLink).toBeVisible();
    await expect(topics.getByRole("link", { name: /카탈로그비공개/ })).toHaveCount(0);
    await webLink.focus();
    await tab.keyboard.press("Enter");
    await expect(tab).toHaveURL(/\/library\?topic=web-network$/);
    await expect(tab.locator("main h2#volumes")).toHaveText("웹·네트워크의 글");
    await tab.goto("/library?topic=web-network&q=주제페이지");
    await expect(tab.getByText("1–24 / 25", { exact: true })).toBeVisible();
    await tab.getByRole("link", { name: "다음 페이지 →", exact: true }).click();
    await expect(tab).toHaveURL(/topic=web-network.*page=1/);
    await tab.locator("#volumes").scrollIntoViewIfNeeded();
    const topicArticle = tab.locator("main h3 a").first();
    await topicArticle.click();
    await expect(tab.locator('footer a[href^="/library?"]')).toHaveAttribute(
      "href",
      /topic=web-network.*page=1/
    );
    await tab.locator('footer a[href^="/library?"]').click();
    await tab.setViewportSize({ width: 820, height: 1180 });
    expect(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await tab.setViewportSize({ width: 390, height: 844 });
    await tab.goto("/library");
    await tab.screenshot({ path: "test-results/library-topics-390.png", fullPage: true });
    expect(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await tab.goto("/library?tag=카탈로그분류");
    await expect(tab.locator("main h2#volumes")).toHaveText("카탈로그분류의 글");
    await expect(tab.getByRole("heading", { name: "카탈로그 다른 글" })).toHaveCount(0);
    await tab.goto("/index?tag=카탈로그분류");
    await expect(tab).toHaveURL(/\/library\?tag=/);
    await expect(tab.getByRole("search")).toBeVisible();
    await expect(tab.getByLabel("분류", { exact: true })).toHaveValue("카탈로그분류");
    await tab.getByLabel("키워드", { exact: true }).fill("네트워크");
    await tab.getByRole("button", { name: "찾기", exact: true }).click();
    await expect(
      tab.getByRole("link", { name: "카탈로그 공개 네트워크", exact: true })
    ).toBeVisible();
    await expect(tab.getByRole("link", { name: "카탈로그 다른 글", exact: true })).toHaveCount(0);
    await tab.getByRole("link", { name: "카탈로그 공개 네트워크", exact: true }).click();
    const back = tab.locator('footer a[href^="/library?"]');
    const href = await back.getAttribute("href");
    const params = new URL(href!, "https://synthetic.invalid").searchParams;
    expect(params.get("tag")).toBe("카탈로그분류");
    expect(params.get("q")).toBe("네트워크");
    await back.click();
    await expect(tab.getByRole("search")).toBeVisible();
    await expect(tab.getByLabel("키워드", { exact: true })).toHaveValue("네트워크");
    expect(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await tab.getByLabel("키워드", { exact: true }).fill("일치하지않는검색어");
    await tab.getByRole("button", { name: "찾기", exact: true }).click();
    await expect(tab.getByText("이 조건에 맞는 글이 없습니다.", { exact: false })).toBeVisible();
    await expect(tab.getByText("콘텐츠 준비 중", { exact: true })).toHaveCount(0);
    await tab.goto("/dictionary");
    await expect(tab.getByText(/아직 Dictionary 글이 없습니다/)).toBeVisible();
    await tab.goto("/journal");
    await expect(tab.getByRole("heading", { name: "질문에서 시작하는 글" })).toBeVisible();
    await tab.goto("/index?letter=D");
    await expect(tab.getByText("도메인 네임 시스템 · Domain Name System")).toBeVisible();
    await tab.getByLabel("용어·별칭 빠르게 찾기").fill("domain name");
    await tab.getByRole("button", { name: "용어 찾기", exact: true }).click();
    await expect(tab).toHaveURL(/keyword=domain/);
    await expect(tab.getByRole("heading", { name: "전체 키워드" })).toBeVisible();
    await tab.getByRole("link", { name: /^DNS ·/ }).click();
    await expect(tab.getByRole("heading", { name: /DNS의 글/ })).toBeVisible();
    await tab.locator("main h3 a").first().click();
    const returnLink = tab.getByRole("navigation", { name: "읽던 목록" }).getByRole("link");
    await expect(returnLink).toHaveAttribute("href", /keyword=domain.*term=dns.*#term-articles$/);
    await expect(
      tab
        .getByRole("navigation", { name: "Article tags" })
        .getByRole("link", { name: "DNS", exact: true })
    ).toHaveAttribute("href", "/index?term=dns#term-articles");
    await expect(tab.locator('footer a[href^="/index?"]')).toHaveAttribute(
      "href",
      /term=dns.*#term-articles$/
    );
    await returnLink.click();
    await expect(tab).toHaveURL(/#term-articles$/);
    await tab.screenshot({ path: "test-results/term-index-390.png", fullPage: true });
    expect(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const changing = await create("성격 변경 합성 글", "DNS", "section-change-ui");
    await page.goto(`/workspace/write/${changing.id}`);
    await page.getByRole("combobox", { name: "글 성격", exact: true }).selectOption("DICTIONARY");
    await page.getByRole("button", { name: "임시저장", exact: true }).click();
    await expect(page.getByText(/본문을 저장했습니다/)).toBeVisible();
    expect(
      (await (await page.request.get("/api/public/documents/section-change-ui")).json())
        .articleSection
    ).toBe("JOURNAL");
    let edited = await (await page.request.get(`/api/workspace/documents/${changing.id}`)).json();
    expect(edited.articleSection).toBe("DICTIONARY");
    const reviewed = await page.request.post(`/api/workspace/documents/${changing.id}/review`, {
      headers,
      data: { expectedRevisionNumber: edited.currentRevisionNumber },
    });
    expect(reviewed.status()).toBe(200);
    edited = await reviewed.json();
    const republished = await page.request.post(`/api/workspace/documents/${changing.id}/publish`, {
      headers,
      data: {
        expectedRevisionNumber: edited.currentRevisionNumber,
        slug: "section-change-ui",
        visibility: "PUBLIC",
      },
    });
    expect(republished.status()).toBe(200);
    edited = await republished.json();
    await tab.goto("/dictionary");
    await expect(
      tab.getByRole("heading", { name: "성격 변경 합성 글", exact: true })
    ).toBeVisible();
    await tab.goto("/library?section=DICTIONARY&topic=web-network");
    await expect(tab.getByRole("heading", { name: "성격 변경 합성 글", exact: true })).toHaveCount(
      0
    );
    await tab.goto("/dictionary?q=성격");
    await tab.getByRole("link", { name: "성격 변경 합성 글", exact: true }).click();
    await expect(tab).toHaveURL(/\/knowledge\/section-change-ui/);
    await expect(tab.locator('footer a[href^="/dictionary?"]')).toHaveAttribute(
      "href",
      `/dictionary?${new URLSearchParams({ q: "성격" })}`
    );
    expect(
      (
        await page.request.post(`/api/workspace/documents/${changing.id}/unpublish`, {
          headers,
          data: { expectedRevisionNumber: edited.currentRevisionNumber },
        })
      ).status()
    ).toBe(200);
  } finally {
    await reader.close();
  }
});
