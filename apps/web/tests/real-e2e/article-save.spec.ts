import { expect, test } from "@playwright/test";
import { expandWritingSettings, login } from "./owner-login";

test("an owner saves, publishes and restores an article through the writing screen", async ({
  page,
  browser,
}) => {
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const related = await page.request.post("/api/workspace/documents", {
    headers,
    data: { title: "Article save QA related article", contentMarkdown: "A linked public article." },
  });
  expect(related.ok()).toBe(true);
  const relatedId = ((await related.json()) as { id: string }).id;
  const relatedPublication = await page.request.post(
    `/api/workspace/documents/${relatedId}/publish`,
    {
      headers,
      data: { expectedRevisionNumber: 1, visibility: "PUBLIC", slug: "article-save-related" },
    }
  );
  expect(relatedPublication.ok()).toBe(true);
  const visual = await page.request.post("/api/workspace/visual-projects", {
    headers,
    data: {
      schemaVersion: 1,
      scenes: [
        {
          id: "scene",
          width: 1080,
          height: 1920,
          durationMillis: 1000,
          elements: [],
          connections: [],
          animations: [],
        },
      ],
    },
  });
  expect(visual.ok()).toBe(true);
  const visualId = ((await visual.json()) as { id: string }).id;
  const series = await page.request.post("/api/workspace/reading-paths", {
    headers,
    data: {
      title: "Article save QA series",
      introduction: "",
      audience: "",
      documentIds: [],
    },
  });
  expect(series.ok()).toBe(true);
  const seriesId = ((await series.json()) as { id: string }).id;

  const reader = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  try {
    const readerPage = await reader.newPage();
    await page.goto("/workspace/write");
    await expandWritingSettings(page);
    await page.getByLabel(/^제목/).fill("Article save draft");
    await page.getByLabel(/^본문/).fill("Original content for the article save journey.");
    await page.getByLabel("글 주소", { exact: true }).fill("article-save-qa");
    await page.getByRole("button", { name: "임시저장", exact: true }).click();
    await expect(page).toHaveURL(/\/workspace\/write\/[a-f0-9-]+$/);
    await expect(page.getByLabel(/^제목/)).toHaveValue("Article save draft");
    const id = new URL(page.url()).pathname.split("/").pop()!;
    expect((await readerPage.goto("/knowledge/article-save-qa"))?.status()).toBe(404);

    await page.getByLabel("글 주소", { exact: true }).fill("article-save-qa");
    await page.getByRole("button", { name: "발행", exact: true }).click();
    await expect(page.getByRole("link", { name: "공개 글 보기" })).toBeVisible();
    await readerPage.goto("/knowledge/article-save-qa");
    await expect(readerPage.getByRole("heading", { name: "Article save draft" })).toBeVisible();

    await expandWritingSettings(page);
    await page.getByLabel(/^제목/).fill("Article save revised");
    await page.getByLabel(/^본문/).fill("Changed content for the article save journey.");
    await page.getByLabel("새 분류").fill("article-save");
    await page.getByRole("button", { name: "분류 추가", exact: true }).click();
    await expect(page.getByLabel("추가할 시리즈")).toBeEnabled();
    await page.getByLabel("추가할 시리즈").selectOption(seriesId);
    const relation = page.getByRole("region", { name: "Related documents" });
    await relation.getByLabel("Find related articles").fill("Article save QA related article");
    await relation.getByRole("button", { name: "Search related articles" }).click();
    await relation
      .getByRole("button", { name: "Add related Article save QA related article" })
      .click();
    await page
      .getByRole("button", { name: new RegExp(`Add Visual .* ${visualId.slice(0, 8)}`) })
      .click();

    const png = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 2;
      canvas.height = 2;
      canvas.getContext("2d")?.fillRect(0, 0, 2, 2);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    await page.getByLabel("Choose image").setInputFiles({
      name: "article-save.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
    await page.getByRole("button", { name: "Upload image" }).click();
    await page.getByLabel("Alternative text for image 1").fill("Article save attachment");
    await page.getByRole("button", { name: "Insert image 1" }).click();
    const articleSave = page.waitForResponse(
      (response) =>
        response.request().method() === "PUT" &&
        response.url().endsWith(`/api/workspace/documents/${id}`)
    );
    await page.getByRole("button", { name: "수정 저장", exact: true }).click();
    const saved = await articleSave;
    expect(saved.ok()).toBe(true);
    expect(saved.request().postDataJSON()).toMatchObject({
      links: {
        relatedArticleIds: [relatedId],
        seriesIds: [seriesId],
        visualIds: [expect.any(String)],
      },
    });
    await readerPage.reload();
    await expect(readerPage.getByRole("heading", { name: "Article save revised" })).toBeVisible();
    await expect(
      readerPage.getByText("Changed content for the article save journey.")
    ).toBeVisible();
    const picture = readerPage.getByRole("img", { name: "Article save attachment" });
    await expect(picture).toBeVisible();
    const image = await picture.getAttribute("src");
    expect(image).toMatch(/\/api\/public\/assets\//);
    expect((await reader.request.get(image!)).ok()).toBe(true);
    await expect(
      readerPage.getByRole("link", { name: "Article save QA related article" })
    ).toBeVisible();
    const visualsResponse = await reader.request.get(
      "/api/public/documents/article-save-qa/visuals"
    );
    expect(visualsResponse.ok()).toBe(true);
    expect(await visualsResponse.json()).toHaveLength(1);
    const publicSeries = await reader.request.get(`/api/public/reading-paths/series-${seriesId}`);
    expect(publicSeries.ok()).toBe(true);
    expect((await publicSeries.json()).steps.map((step: { slug: string }) => step.slug)).toEqual([
      "article-save-qa",
    ]);

    await page.goto(`/workspace/documents/${id}/revisions/2`);
    await page.getByRole("button", { name: "이 버전으로 복원", exact: true }).click();
    await expect(page.getByLabel(/^제목/)).toHaveValue("Article save draft");
    await readerPage.reload();
    await expect(readerPage.getByRole("heading", { name: "Article save draft" })).toBeVisible();
    await expect(
      readerPage.getByText("Original content for the article save journey.")
    ).toBeVisible();
    expect((await reader.request.get(image!)).status()).toBe(404);
    await expect(
      readerPage.getByRole("link", { name: "Article save QA related article" })
    ).toBeVisible();
    const tags = await reader.request.get("/api/public/documents/article-save-qa/tags");
    expect(
      (await tags.json()).map((tag: { normalizedName: string }) => tag.normalizedName)
    ).toEqual(["article-save"]);
  } finally {
    await reader.close();
  }
});
