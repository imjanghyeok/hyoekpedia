import { expect, test } from "@playwright/test";
const id = "00000000-0000-0000-0000-000000000003";
const slug = "transaction-boundaries";
test.beforeEach(async ({ context, request }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
  await context.addCookies([
    { name: "KNOWLEDGE_OS_SESSION", value: "e2e", url: "http://127.0.0.1:13000" },
  ]);
});
test("published working edits remain private until review, preview and explicit republication", async ({
  page,
}) => {
  const original = await (await page.request.get(`/api/public/documents/${slug}`)).json();
  await page.goto(`/workspace/documents/${id}`);
  await expect(page.getByRole("combobox", { name: "Lifecycle", exact: true })).toBeDisabled();
  await page.getByLabel(/^Title/).fill("Revised published article");
  await page.getByLabel(/^Markdown/).fill("Private new body awaiting review");
  await page.getByRole("button", { name: "Save revision", exact: true }).click();
  await expect(page.getByText("Saved revision 2.", { exact: true })).toBeVisible();
  expect(await (await page.request.get(`/api/public/documents/${slug}`)).json()).toEqual(original);
  await expect(page.getByRole("button", { name: "Preview public page" })).toHaveCount(0);
  await page.getByRole("button", { name: "Review working revision" }).click();
  await expect(page.getByLabel(/^Public slug/)).not.toBeEditable();
  await page.getByRole("button", { name: "Preview public page" }).click();
  await expect(page.getByRole("article", { name: "Public document preview" })).toContainText(
    "Private new body awaiting review"
  );
  expect(await (await page.request.get(`/api/public/documents/${slug}`)).json()).toEqual(original);
  await page.getByLabel(/^Summary/).fill("A change after review requires another review");
  await page.getByRole("button", { name: "Save revision", exact: true }).click();
  await expect(page.getByText("Saved revision 4.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Republish reviewed document" })).toHaveCount(0);
  await page.getByRole("button", { name: "Review working revision" }).click();
  await page.getByRole("button", { name: "Preview public page" }).click();
  await page.getByRole("button", { name: "Republish reviewed document" }).click();
  await expect(page.getByText("공개본: 버전 6 · 작업본: 버전 6")).toBeVisible();
  const revised = await (await page.request.get(`/api/public/documents/${slug}`)).json();
  expect(revised.title).toBe("Revised published article");
  expect(revised.publishedAt).toBe(original.publishedAt);
  expect(revised.slug).toBe(original.slug);
  expect(revised.renderedHtml).toContain("Private new body awaiting review");
});

test("published private working drafts recover after reload and stale publication never changes the public version", async ({
  page,
}) => {
  await page.goto(`/workspace/documents/${id}`);
  await page.getByLabel(/^Markdown/).fill("Private published-document recovery");
  await page.getByLabel("Keep a recovery copy in this tab").check();
  await expect
    .poll(() =>
      page.evaluate(() =>
        sessionStorage.getItem(
          "knowledge-os:private-draft:local:1:00000000-0000-0000-0000-000000000003"
        )
      )
    )
    .toContain("Private published-document recovery");
  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();
  await page.getByRole("button", { name: "Restore recovery copy" }).click();
  await expect(page.getByLabel(/^Markdown/)).toHaveValue("Private published-document recovery");
  await page.request.put(`/api/workspace/documents/${id}`, {
    data: {
      expectedRevisionNumber: 1,
      title: "Other working title",
      summary: "",
      contentMarkdown: "Other private body",
      lifecycle: "PUBLISHED",
      knowledgeMaturity: "SEED",
    },
  });
  await page.getByRole("button", { name: "Save revision", exact: true }).click();
  await page.getByRole("button", { name: "Load latest revision for comparison" }).click();
  await page.getByRole("button", { name: "Keep my draft on latest revision" }).click();
  await page.getByRole("button", { name: "Save revision", exact: true }).click();
  await expect(page.getByText("Saved revision 3.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Review working revision" }).click();
  await page.getByRole("button", { name: "Preview public page" }).click();
  // This scenario races publication after a successful preview, not the preview request itself.
  await expect(page.getByRole("button", { name: "Republish reviewed document" })).toBeEnabled();
  await page.request.put(`/api/workspace/documents/${id}`, {
    data: {
      expectedRevisionNumber: 4,
      title: "Another race",
      summary: "",
      contentMarkdown: "Other private body",
      lifecycle: "PUBLISHED",
      knowledgeMaturity: "SEED",
    },
  });
  await page.getByRole("button", { name: "Republish reviewed document" }).click();
  await expect(
    page.getByText(
      "This document changed after you opened it. Load the latest revision for comparison before saving again."
    )
  ).toBeVisible();
  expect((await (await page.request.get(`/api/public/documents/${slug}`)).json()).title).toBe(
    "Transaction boundaries"
  );
  await expect(page.getByLabel(/^Markdown/)).toHaveValue("Private published-document recovery");
});

test("legacy unpublished slug remains fixed without a published revision pointer", async ({
  page,
}) => {
  await page.request.post("/api/e2e/legacy-unpublished");
  await page.goto(`/workspace/documents/${id}`);
  await expect(page.getByLabel(/^Public slug/)).toHaveValue(slug);
  await expect(page.getByLabel(/^Public slug/)).not.toBeEditable();
});
