import { expandWritingSettings } from "./owner-login";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

test("real prerequisites preserve dirty text, require republication, reject cycles and exclude hidden backlinks", async ({
  page,
  browser,
}) => {
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  async function create(title: string, slug?: string) {
    const created = await page.request.post("/api/workspace/documents", {
      headers,
      data: {
        type: "KNOWLEDGE",
        title,
        contentMarkdown: "Synthetic prerequisite body",
        knowledgeMaturity: "SEED",
      },
    });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    if (!slug) return id as string;
    expect(
      (
        await page.request.post(`/api/workspace/documents/${id}/review`, {
          headers,
          data: { expectedRevisionNumber: 1 },
        })
      ).status()
    ).toBe(200);
    expect(
      (
        await page.request.post(`/api/workspace/documents/${id}/publish`, {
          headers,
          data: { expectedRevisionNumber: 2, slug, visibility: "PUBLIC" },
        })
      ).status()
    ).toBe(200);
    return id as string;
  }
  const foundation = await create("Synthetic foundation", "prerequisite-foundation");
  const advanced = await create("Synthetic advanced", "prerequisite-advanced");
  const hidden = await create("SECRET unpublished prerequisite");
  await page.goto(`/workspace/documents/${advanced}`);
  const region = page.getByRole("region", { name: "Prerequisite knowledge" });
  await expandWritingSettings(page);
  await expect(region.getByText("No prerequisite articles selected.")).toBeVisible();
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:Markdown|본문)/).fill("Preserved unsaved prerequisite body");
  await region.getByLabel("Find prerequisite articles").fill("Synthetic foundation");
  await region.getByLabel("Find prerequisite articles").press("Enter");
  await region
    .getByRole("button", { name: "Add prerequisite Synthetic foundation", exact: true })
    .press("Enter");
  await region.getByRole("button", { name: "Save prerequisite links", exact: true }).click();
  await expandWritingSettings(page);
  await expect(region.getByText(/Prerequisite links saved/)).toBeVisible();
  await expandWritingSettings(page);
  await expect(page.getByLabel(/^(?:Markdown|본문)/)).toHaveValue(
    "Preserved unsaved prerequisite body"
  );
  const anonymous = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    javaScriptEnabled: false,
  });
  try {
    expect(
      await (
        await anonymous.request.get("/api/public/documents/prerequisite-advanced/prerequisites")
      ).json()
    ).toEqual([]);
    let current = await (await page.request.get(`/api/workspace/documents/${advanced}`)).json();
    expect(current.publicationReviewed).toBe(false);
    expect(
      (
        await page.request.post(`/api/workspace/documents/${advanced}/review`, {
          headers,
          data: { expectedRevisionNumber: current.currentRevisionNumber },
        })
      ).status()
    ).toBe(200);
    current = await (await page.request.get(`/api/workspace/documents/${advanced}`)).json();
    expect(
      (
        await page.request.post(`/api/workspace/documents/${advanced}/publish`, {
          headers,
          data: {
            expectedRevisionNumber: current.currentRevisionNumber,
            slug: "prerequisite-advanced",
            visibility: "PUBLIC",
          },
        })
      ).status()
    ).toBe(200);
    const reader = await anonymous.newPage();
    await reader.goto("/knowledge/prerequisite-advanced");
    await expect(
      reader
        .getByRole("navigation", { name: "먼저 읽을 지식" })
        .getByRole("link", { name: "Synthetic foundation" })
    ).toBeVisible();
    await reader.goto("/knowledge/prerequisite-foundation");
    await reader.locator("summary", { hasText: "참조 관계 보기" }).click();
    await expect(
      reader
        .getByRole("navigation", { name: "이 지식을 바탕으로 읽을 글" })
        .getByRole("link", { name: "Synthetic advanced" })
    ).toBeVisible();
    const base = await (await page.request.get(`/api/workspace/documents/${foundation}`)).json();
    const cycle = await page.request.put(`/api/workspace/documents/${foundation}/prerequisites`, {
      headers,
      data: { expectedRevisionNumber: base.currentRevisionNumber, prerequisiteIds: [advanced] },
    });
    expect(cycle.status()).toBe(409);
    expect((await cycle.json()).code).toBe("DOCUMENT_RELATION_CYCLE");
    const secret = await (await page.request.get(`/api/workspace/documents/${hidden}`)).json();
    expect(
      (
        await page.request.put(`/api/workspace/documents/${hidden}/prerequisites`, {
          headers,
          data: {
            expectedRevisionNumber: secret.currentRevisionNumber,
            prerequisiteIds: [foundation],
          },
        })
      ).status()
    ).toBe(200);
    expect(
      (
        await page.request.post(`/api/workspace/documents/${hidden}/review`, {
          headers,
          data: { expectedRevisionNumber: secret.currentRevisionNumber + 1 },
        })
      ).status()
    ).toBe(200);
    expect(
      (
        await page.request.post(`/api/workspace/documents/${hidden}/publish`, {
          headers,
          data: {
            expectedRevisionNumber: secret.currentRevisionNumber + 2,
            slug: "prerequisite-hidden",
            visibility: "UNLISTED",
          },
        })
      ).status()
    ).toBe(400);
    const backlinks = await anonymous.request.get(
      "/api/public/documents/prerequisite-foundation/backlinks"
    );
    expect(await backlinks.text()).not.toContain("SECRET");
    expect((await reader.goto("/knowledge/prerequisite-hidden"))?.status()).toBe(404);
    expect(
      (
        await page.request.post(`/api/workspace/documents/${foundation}/unpublish`, {
          headers,
          data: { expectedRevisionNumber: base.currentRevisionNumber },
        })
      ).status()
    ).toBe(200);
    await reader.goto("/knowledge/prerequisite-advanced");
    await expect(reader.getByRole("navigation", { name: "먼저 읽을 지식" })).toHaveCount(0);
    await expect(reader.getByText("Synthetic prerequisite body", { exact: true })).toBeVisible();
  } finally {
    await anonymous.close();
  }
});
