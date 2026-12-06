import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

test("real public search returns published title/body matches and removes unpublished results", async ({
  page,
  browser,
}) => {
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  async function create(title: string, summary: string, slug?: string, visibility = "PUBLIC") {
    const created = await page.request.post("/api/workspace/documents", {
      headers,
      data: {
        type: "KNOWLEDGE",
        title,
        summary,
        contentMarkdown: "Synthetic search body-only-hidden-term",
        lifecycle: "DRAFT",
        knowledgeMaturity: "SEED",
      },
    });
    expect(created.status()).toBe(201);
    let document = await created.json();
    if (slug) {
      const reviewed = await page.request.post(`/api/workspace/documents/${document.id}/review`, {
        headers,
        data: { expectedRevisionNumber: document.currentRevisionNumber },
      });
      expect(reviewed.ok()).toBeTruthy();
      document = await reviewed.json();
      const published = await page.request.post(`/api/workspace/documents/${document.id}/publish`, {
        headers,
        data: { expectedRevisionNumber: document.currentRevisionNumber, slug, visibility },
      });
      expect(published.ok()).toBeTruthy();
      document = await published.json();
    }
    return document;
  }
  const listed = await create(
    "검색 한글 100% _ \\ reference",
    "Summary-only-SearchMarker",
    "public-search-reference"
  );
  await create("검색 private secret", "Summary-only-SearchMarker");
  const anonymous = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  const reader = await anonymous.newPage();
  await reader.goto("/search");
  await reader.getByRole("searchbox", { name: "공개 글 검색" }).fill("한글 100% _ \\");
  await reader.getByRole("button", { name: "검색", exact: true }).click();
  await expect(reader.getByRole("heading", { name: "검색 결과", exact: true })).toBeVisible();
  await expect(reader.getByText("1–1 / 1", { exact: true })).toBeVisible();
  await expect(reader.getByRole("link", { name: listed.title, exact: true })).toBeVisible();
  for (const query of ["검색", "body-only-hidden-term"]) {
    await reader.goto(`/search?q=${encodeURIComponent(query)}`);
    await expect(reader.getByRole("heading", { name: "검색 결과", exact: true })).toBeVisible();
    await expect(reader.getByText("1–1 / 1", { exact: true })).toBeVisible();
    await expect(reader.locator("main ol li")).toHaveCount(1);
    expect(await reader.content()).not.toContain("private secret");
  }
  await reader.goto("/search?q=summary-only-searchmarker");
  await expect(
    reader.getByText("검색 결과가 없습니다. 다른 기술명이나 키워드로 다시 찾아보세요.")
  ).toBeVisible();
  const removed = await page.request.post(`/api/workspace/documents/${listed.id}/unpublish`, {
    headers,
    data: { expectedRevisionNumber: listed.currentRevisionNumber },
  });
  expect(removed.ok()).toBeTruthy();
  await reader.goto("/search?q=body-only-hidden-term");
  await expect(
    reader.getByText("검색 결과가 없습니다. 다른 기술명이나 키워드로 다시 찾아보세요.")
  ).toBeVisible();
  await anonymous.close();
});
