import { expandWritingSettings } from "./owner-login";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

test("owner orders and explicitly publishes a path; hidden step withdraws whole path", async ({
  page,
  browser,
}) => {
  await login(page);
  const api = page.context().request;
  const owner = await (await api.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const documents = [];
  for (const [title, slug] of [
    ["Reading path A", "reading-path-a"],
    ["Reading path B", "reading-path-b"],
  ]) {
    const response = await api.post("/api/workspace/documents", {
      headers,
      data: {
        type: "KNOWLEDGE",
        title,
        summary: "Synthetic path test",
        contentMarkdown: "Synthetic test content only.",
        knowledgeMaturity: "SEED",
      },
    });
    expect(response.status()).toBe(201);
    const doc = await response.json();
    expect(
      (
        await api.post(`/api/workspace/documents/${doc.id}/review`, {
          headers,
          data: { expectedRevisionNumber: 1 },
        })
      ).status()
    ).toBe(200);
    const published = await api.post(`/api/workspace/documents/${doc.id}/publish`, {
      headers,
      data: { expectedRevisionNumber: 2, slug, visibility: "PUBLIC" },
    });
    expect(published.status()).toBe(200);
    documents.push(await published.json());
  }
  await page.goto("/workspace/reading-paths/new");
  await expandWritingSettings(page);
  await page.getByLabel("제목", { exact: true }).fill("Synthetic owner reading path");
  await expandWritingSettings(page);
  await page.getByLabel("소개", { exact: true }).fill("Read B then A");
  await expandWritingSettings(page);
  await page.getByLabel("권장 대상", { exact: true }).fill("Test readers");
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "추가: Reading path A", exact: true }).click();
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "추가: Reading path B", exact: true }).click();
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "Reading path B 위로", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "작업본 저장", exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByRole("status")).toContainText("저장했습니다");
  const href = await page.getByRole("link", { name: "저장된 최신 경로 열기" }).getAttribute("href");
  const id = href!.split("/").at(-1)!;
  await expandWritingSettings(page);
  await page.getByLabel("공개 주소", { exact: true }).fill("synthetic-reading-path");
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "검토한 경로 발행" }).click();
  await expandWritingSettings(page);
  await expect(page.getByRole("status")).toContainText("명시적으로 발행");
  await expandWritingSettings(page);
  await page.getByLabel("소개", { exact: true }).fill("Retain unsaved working input");
  await expandWritingSettings(page);
  await expect(page.getByRole("button", { name: "검토한 경로 발행" })).toBeDisabled();
  await page.route(`**/api/workspace/reading-paths/${id}`, async (route) => {
    if (route.request().method() === "PUT")
      await route.fulfill({
        status: 409,
        contentType: "application/json",
        body: '{"code":"STALE_READING_PATH_REVISION"}',
      });
    else await route.continue();
  });
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "작업본 저장", exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByRole("status")).toContainText("충돌");
  await expect(page.getByLabel("소개", { exact: true })).toHaveValue(
    "Retain unsaved working input"
  );
  const anonymous = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    viewport: { width: 375, height: 812 },
    javaScriptEnabled: false,
  });
  try {
    const reader = await anonymous.newPage();
    await reader.goto("/reading-paths/synthetic-reading-path");
    await expect(
      reader.getByRole("heading", { name: "Synthetic owner reading path" })
    ).toBeVisible();
    await expect(reader.locator("ol li").first()).toContainText("Reading path B");
    await expect(reader.getByRole("link", { name: "Reading path B" })).toHaveAttribute(
      "href",
      "/knowledge/reading-path-b?readingPath=synthetic-reading-path"
    );
    expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    await expect(
      reader
        .getByRole("navigation", { name: "Hyeokpedia navigation" })
        .getByRole("link", { name: "Series", exact: true })
    ).toBeVisible();
    await expect(reader.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /\/reading-paths\/synthetic-reading-path$/
    );
    await reader.getByRole("link", { name: "Reading path B", exact: true }).press("Enter");
    const context = reader.getByRole("navigation", { name: "현재 글의 읽기 경로" });
    await expect(context).toContainText("1 / 2 단계");
    await context.getByRole("link", { name: "다음: Reading path A" }).click();
    await expect(reader).toHaveURL(/reading-path-a\?readingPath=synthetic-reading-path$/);
    await expect(reader.getByRole("navigation", { name: "현재 글의 읽기 경로" })).toContainText(
      "2 / 2 단계"
    );
    await expect(reader.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /\/knowledge\/reading-path-a$/
    );
    await reader.goto("/knowledge/reading-path-b");
    await expect(reader.getByText("이 글을 읽을 경로를 선택하세요.")).toBeVisible();
    await expect(reader.getByRole("link", { name: "다음: Reading path A" })).toHaveCount(0);
    await reader.goto(
      "/knowledge/reading-path-b?readingPath=synthetic-reading-path&readingPath=secret"
    );
    await expect(reader.getByText("이 글을 읽을 경로를 선택하세요.")).toBeVisible();
    const publicPath = await (
      await anonymous.request.get("/api/public/reading-paths/synthetic-reading-path")
    ).json();
    expect(publicPath.introduction).toBe("Read B then A");
    expect(JSON.stringify(publicPath)).not.toContain(documents[0].id);
    expect(
      (
        await api.put(`/api/workspace/reading-paths/${id}`, {
          headers,
          data: {
            title: "Working path",
            introduction: "Unpublished changed order",
            audience: "Test readers",
            documentIds: [documents[1].id],
            expectedRevisionNumber: 2,
          },
        })
      ).status()
    ).toBe(200);
    expect(
      (
        await api.post(`/api/workspace/documents/${documents[0].id}/unpublish`, {
          headers,
          data: { expectedRevisionNumber: 3 },
        })
      ).status()
    ).toBe(200);
    expect(
      (await anonymous.request.get("/api/public/reading-paths/synthetic-reading-path")).status()
    ).toBe(404);
    expect(
      await (
        await anonymous.request.get("/api/public/documents/reading-path-b/reading-paths")
      ).json()
    ).toEqual([]);
    const ownerCheck = await page.context().newPage();
    await ownerCheck.goto(`/workspace/reading-paths/${id}`);
    const publishedState = ownerCheck.getByRole("region", { name: "현재 공개본 상태" });
    await expect(publishedState).toContainText("경로 전체가 숨겨져");
    await expect(publishedState).toContainText("Reading path A");
    await ownerCheck.close();
  } finally {
    await anonymous.close();
  }
});
