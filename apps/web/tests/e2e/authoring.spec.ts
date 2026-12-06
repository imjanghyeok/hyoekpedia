import { expect, test } from "@playwright/test";

test.beforeEach(async ({ context, request }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
  await context.addCookies([
    { name: "KNOWLEDGE_OS_SESSION", value: "e2e", url: "http://127.0.0.1:13000" },
  ]);
});

test("formatting preserves selected text, keyboard focus and unsaved state", async ({ page }) => {
  await page.goto("/workspace/documents/new");
  const text = page.getByLabel(/^Markdown/);
  await text.fill("selected text");
  await text.press("ControlOrMeta+a");
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await expect(text).toBeFocused();
  await expect(text).toHaveValue("**selected text**");
  expect(
    await text.evaluate((element: HTMLTextAreaElement) =>
      element.value.slice(element.selectionStart, element.selectionEnd)
    )
  ).toBe("selected text");
  await text.press("Control+i");
  await expect(text).toHaveValue("***selected text***");
  await page.getByRole("button", { name: "Table", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(text).toBeFocused();
  await expect(text).toHaveValue(/\*\*\*selected text\*\*\*\n\n\| Column \| Value \|/);
  await expect(page.getByText("Unsaved changes", { exact: true })).toBeVisible();
});

test("latest preview wins, and network/session failures preserve the draft", async ({ page }) => {
  let releaseOld!: () => void;
  const held = new Promise<void>((resolve) => {
    releaseOld = resolve;
  });
  let oldStarted!: () => void;
  const started = new Promise<void>((resolve) => {
    oldStarted = resolve;
  });
  let oldCompleted!: () => void;
  const completed = new Promise<void>((resolve) => {
    oldCompleted = resolve;
  });
  await page.route("**/api/workspace/markdown-preview", async (route) => {
    const content = route.request().postDataJSON().contentMarkdown;
    if (content === "old draft") {
      oldStarted();
      await held;
    }
    await route.fulfill({
      json: { renderedHtml: `<p>${content}</p>`, renderingPolicyVersion: "test" },
    });
    if (content === "old draft") oldCompleted();
  });
  await page.goto("/workspace/documents/new");
  const text = page.getByLabel(/^Markdown/);
  await text.fill("old draft");
  await started;
  await text.fill("latest draft");
  const preview = page.getByLabel("Unsaved Markdown rendering");
  await expect(preview).toHaveText("latest draft");
  releaseOld();
  await completed;
  await expect(preview).toHaveText("latest draft");
  await page.unroute("**/api/workspace/markdown-preview");
  await page.route("**/api/workspace/markdown-preview", (route) => route.abort());
  await text.fill("network retained");
  await expect(
    page.getByText(
      "Could not render the preview. Your draft is unchanged. Retry when the connection returns."
    )
  ).toBeVisible();
  await expect(text).toHaveValue("network retained");
  await page.unroute("**/api/workspace/markdown-preview");
  await page.route("**/api/workspace/markdown-preview", (route) =>
    route.fulfill({ status: 401, json: { code: "AUTHENTICATION_REQUIRED" } })
  );
  await page.getByRole("button", { name: "Retry authoring preview" }).click();
  await expect(page.getByRole("region", { name: "Session recovery" })).toBeVisible();
  await expect(text).toHaveValue("network retained");
});
