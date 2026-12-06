import { expect, test } from "@playwright/test";
import { login, expandWritingSettings } from "./owner-login";

test("historical content becomes an explicitly saved working revision while the public snapshot and original history remain intact", async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const createdResponse = await page.request.post("/api/workspace/documents", {
    headers,
    data: {
      type: "KNOWLEDGE",
      title: "Historical title",
      summary: "Past summary",
      contentMarkdown: "Original line\n\nRepeated\nRepeated",
      knowledgeMaturity: "SEED",
    },
  });
  expect(createdResponse.status()).toBe(201);
  const created = await createdResponse.json();
  const base = `/api/workspace/documents/${created.id}`;
  const changed = await (
    await page.request.put(base, {
      headers,
      data: {
        expectedRevisionNumber: 1,
        title: "Public latest title",
        summary: "Latest summary",
        contentMarkdown: "Latest public line",
        lifecycle: "DRAFT",
        knowledgeMaturity: "SEED",
        changeReason: "Synthetic comparison",
      },
    })
  ).json();
  const reviewed = await (
    await page.request.post(`${base}/review`, {
      headers,
      data: { expectedRevisionNumber: changed.currentRevisionNumber },
    })
  ).json();
  const publishedResponse = await page.request.post(`${base}/publish`, {
    headers,
    data: {
      expectedRevisionNumber: reviewed.currentRevisionNumber,
      slug: "revision-restore-proof",
      visibility: "PUBLIC",
    },
  });
  expect(publishedResponse.status()).toBe(200);
  const published = await publishedResponse.json();
  await page.goto(`/workspace/documents/${created.id}`);
  const compareButton = page.getByRole("button", { name: "버전 1 비교", exact: true });
  await expect(compareButton).not.toBeVisible();
  await page.locator("summary").filter({ hasText: "이전 버전 보기" }).click();
  await expect(compareButton).toBeVisible();
  await page.goto(`/workspace/write/${created.id}`);
  await expandWritingSettings(page);
  await expect(compareButton).not.toBeVisible();
  await page.locator("summary").filter({ hasText: "이전 버전 보기" }).click();

  await expect(page.getByRole("region", { name: "게시 준비 상태" })).toContainText(
    `현재 작업본: 버전 ${published.currentRevisionNumber}`
  );
  await page.getByRole("button", { name: "버전 1 비교", exact: true }).click();
  const comparison = page.getByRole("region", { name: "과거 버전 비교" });
  await expect(comparison).toContainText("Historical title");
  await expect(comparison.locator('[data-change="removed"]').first()).toContainText(
    "Original line"
  );
  await expect(comparison.locator('[data-change="added"]').first()).toContainText(
    "Latest public line"
  );
  await page.getByRole("textbox", { name: /^본문/ }).fill("Unsaved owner text");
  page.once("dialog", (dialog) => dialog.dismiss());
  await comparison.getByRole("button", { name: "이 버전을 편집 초안으로 불러오기" }).click();
  await expect(page.getByRole("textbox", { name: /^본문/ })).toHaveValue("Unsaved owner text");
  page.once("dialog", (dialog) => dialog.accept());
  await comparison.getByRole("button", { name: "이 버전을 편집 초안으로 불러오기" }).click();
  await expect(page.getByRole("textbox", { name: /^제목/ })).toHaveValue("Historical title");
  await expect(page.getByRole("textbox", { name: /^본문/ })).toHaveValue(created.contentMarkdown);
  // Restoring to the editor makes no write and no publication command.
  expect((await (await page.request.get(base)).json()).currentRevisionNumber).toBe(
    published.currentRevisionNumber
  );
  await page.getByRole("button", { name: "임시저장", exact: true }).click();
  await expect(
    page.getByText(`본문을 저장했습니다. (버전 ${published.currentRevisionNumber + 1})`, {
      exact: true,
    })
  ).toBeVisible();
  const saved = await (await page.request.get(base)).json();
  expect(saved.lifecycle).toBe("PUBLISHED");
  expect(saved.publicationReviewed).toBe(false);
  expect(saved.publishedRevisionNumber).toBe(published.publishedRevisionNumber);
  expect(saved.slug).toBe("revision-restore-proof");
  expect((await (await page.request.get(`${base}/revisions/1`)).json()).title).toBe(
    "Historical title"
  );
  const anonymous = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  try {
    expect((await anonymous.request.get(`${base}/revisions/1`)).status()).toBe(401);
    const publicDoc = await (
      await anonymous.request.get("/api/public/documents/revision-restore-proof")
    ).json();
    expect(publicDoc.title).toBe("Public latest title");
    expect(JSON.stringify(publicDoc)).not.toContain("Original line");
  } finally {
    await anonymous.close();
  }
  await expandWritingSettings(page);
  await page.route(`**${base}/revisions/1`, (route) => route.fulfill({ status: 401, body: "{}" }));
  await page.getByRole("button", { name: "버전 1 비교", exact: true }).click();
  await expect(
    page.getByText("로그인이 만료됐습니다. 작성 중인 내용은 유지됩니다.", { exact: true })
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: /^본문/ })).toHaveValue(created.contentMarkdown);
});
