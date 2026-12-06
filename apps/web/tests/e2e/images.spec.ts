import { expect, test } from "@playwright/test";

const documentId = "00000000-0000-0000-0000-000000000001";
const assetId = "00000000-0000-0000-0000-000000000099";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=",
  "base64"
);
const asset = {
  id: assetId,
  documentId,
  contentType: "image/png",
  byteSize: png.length,
  width: 1,
  height: 1,
  markdown: `![image](asset:${assetId})`,
  previewUrl: `/api/workspace/assets/${assetId}`,
};

test.beforeEach(async ({ context, request }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
  await context.addCookies([
    { name: "KNOWLEDGE_OS_SESSION", value: "e2e", url: "http://127.0.0.1:13000" },
  ]);
});

test("saved document uploads privately, inserts escaped alt at selection, and keeps draft on referenced deletion", async ({
  page,
}) => {
  await page.goto("/workspace/documents/new");
  await expect(
    page.getByText("Save this document first to attach images. Your unsaved Markdown stays here.")
  ).toBeVisible();
  await page.route(`**/api/workspace/documents/${documentId}/assets`, (route) =>
    route.fulfill({
      status: route.request().method() === "POST" ? 201 : 200,
      json: route.request().method() === "POST" ? asset : [],
    })
  );
  await page.route(`**/api/workspace/assets/${assetId}`, (route) =>
    route.request().method() === "DELETE"
      ? route.fulfill({ status: 409, json: { code: "ASSET_IN_USE" } })
      : route.fulfill({ contentType: "image/png", body: png })
  );
  await page.goto(`/workspace/documents/${documentId}`);
  await page
    .getByLabel("Choose image")
    .setInputFiles({ name: "test.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Upload image", exact: true }).click();
  await page.getByLabel("Alternative text for image 1").fill("Diagram [one]");
  const markdown = page.getByLabel(/^Markdown/);
  await markdown.fill("Before replace after");
  await markdown.evaluate((input: HTMLTextAreaElement) => input.setSelectionRange(7, 14));
  await page.getByRole("button", { name: "Insert image 1", exact: true }).focus();
  await page.keyboard.press("Enter");
  const expected = `Before ![Diagram \\[one\\]](asset:${assetId}) after`;
  await expect(markdown).toHaveValue(expected);
  await expect(markdown).toBeFocused();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete image 1", exact: true }).click();
  await expect(page.getByText(/This image is referenced by the saved working draft/)).toBeVisible();
  await expect(markdown).toHaveValue(expected);
  await page.route(`**/api/workspace/documents/${documentId}`, (route) =>
    route.fulfill({ status: 400, json: { code: "ASSET_REFERENCE_INVALID" } })
  );
  await page.getByRole("button", { name: "Save revision", exact: true }).click();
  await expect(
    page.getByText(/An image reference is missing or belongs to another document/)
  ).toBeVisible();
  await expect(markdown).toHaveValue(expected);
});

test("image limits and expired upload preserve the draft", async ({ page }) => {
  await page.goto(`/workspace/documents/${documentId}`);
  const markdown = page.getByLabel(/^Markdown/);
  await markdown.fill("Keep image draft");
  await page.getByLabel("Choose image").setInputFiles({
    name: "unsafe.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<svg/>"),
  });
  await page.getByRole("button", { name: "Upload image", exact: true }).click();
  await expect(page.getByText(/Choose a PNG or JPEG file no larger/)).toBeVisible();
  await page.route(`**/api/workspace/documents/${documentId}/assets`, (route) =>
    route.fulfill({ status: 401, json: { code: "AUTHENTICATION_REQUIRED" } })
  );
  await page
    .getByLabel("Choose image")
    .setInputFiles({ name: "test.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Upload image", exact: true }).click();
  await expect(page.getByRole("region", { name: "Session recovery" })).toBeVisible();
  await expect(markdown).toHaveValue("Keep image draft");
});
