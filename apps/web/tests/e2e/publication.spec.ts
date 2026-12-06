import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
});

test("owner publishes, an anonymous reader reads, and unpublish removes every public projection", async ({
  browser,
}) => {
  const ownerContext = await browser.newContext();
  await ownerContext.addCookies([
    {
      name: "KNOWLEDGE_OS_SESSION",
      value: "e2e",
      url: "http://127.0.0.1:13000",
    },
  ]);
  const ownerPage = await ownerContext.newPage();

  await ownerPage.goto("/workspace");
  await ownerPage.getByRole("link", { name: "New document" }).click();
  await ownerPage.getByLabel(/^Title/).fill("Safe publication flow");
  await ownerPage.getByLabel(/^Summary/).fill("A reviewed end-to-end publication contract.");
  await ownerPage
    .getByLabel(/^Markdown/)
    .fill(
      [
        "## One canonical projection",
        "Anonymous readers see only approved fields.",
        "[External reference](https://example.com)",
        "<script>window.privateLeak = true</script>",
      ].join("\n")
    );

  const historyDialogPromise = ownerPage.waitForEvent("dialog");
  await ownerPage.evaluate(() => window.history.back());
  const historyDialog = await historyDialogPromise;
  expect(historyDialog.message()).toContain("Discard unsaved edits");
  await historyDialog.dismiss();
  await expect(ownerPage).toHaveURL(/\/workspace\/documents\/new$/);
  await expect(ownerPage.getByLabel(/^Title/)).toHaveValue("Safe publication flow");
  await expect
    .poll(() => ownerPage.evaluate(() => window.history.state?.knowledgeOsEditorGuard === true))
    .toBe(true);

  await ownerPage.getByRole("button", { name: "Create private document" }).click();
  await expect(ownerPage.getByLabel(/^Title/)).toBeDisabled();
  await expect(ownerPage.getByLabel(/^Summary/)).toBeDisabled();
  await expect(ownerPage.getByLabel(/^Markdown/)).toBeDisabled();
  await expect(ownerPage).toHaveURL(/\/workspace\/documents\/[0-9a-f-]+$/);

  await ownerPage.getByRole("button", { name: "Move to review" }).click();
  await expect(ownerPage.getByRole("heading", { name: "Preview and publish" })).toBeVisible();
  await ownerPage.getByLabel("Public slug").fill("safe-publication-flow");
  await ownerPage.getByRole("button", { name: "Preview public page" }).click();
  await expect(ownerPage.getByRole("article", { name: "Public document preview" })).toContainText(
    "One canonical projection"
  );
  await expect(
    ownerPage.getByRole("article", { name: "Public document preview" }).locator("script")
  ).toHaveCount(0);
  await ownerPage.getByRole("button", { name: "Publish reviewed document" }).click();
  await expect(ownerPage.getByRole("heading", { name: "Published" })).toBeVisible();

  const readerContext = await browser.newContext();
  const readerPage = await readerContext.newPage();
  const homeResponse = await readerPage.goto("/");
  expect(homeResponse?.headers()["cache-control"]).toContain("no-cache");
  expect(homeResponse?.headers()["cache-control"]).toContain("must-revalidate");
  const csp = homeResponse?.headers()["content-security-policy"] ?? "";
  expect(csp).toContain("object-src 'none'");
  expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
  await expect(readerPage.getByRole("heading", { name: "Safe publication flow" })).toBeVisible();
  expect(await readerPage.content()).not.toContain("PRIVATE-SOURCE-MARKER");

  await readerPage
    .getByRole("heading", { name: "Safe publication flow" })
    .getByRole("link")
    .click();
  await expect(readerPage).toHaveTitle("Safe publication flow | Hyeokpedia");
  await expect(readerPage.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(
    readerPage.getByRole("heading", { level: 1, name: "Safe publication flow" })
  ).toBeVisible();
  await expect(readerPage.locator("article script")).toHaveCount(0);
  await expect(readerPage.getByRole("link", { name: "External reference" })).toHaveAttribute(
    "rel",
    "nofollow noopener noreferrer"
  );
  const accessibility = await new AxeBuilder({ page: readerPage }).analyze();
  expect(
    accessibility.violations.filter((violation) =>
      ["serious", "critical"].includes(violation.impact ?? "")
    )
  ).toEqual([]);
  const knowledgeHomeLink = readerPage.getByRole("link", { name: "Hyeokpedia home" });
  for (
    let index = 0;
    index < 6 &&
    !(await knowledgeHomeLink.evaluate((element) => element === document.activeElement));
    index += 1
  ) {
    await readerPage.keyboard.press("Tab");
  }
  await expect(knowledgeHomeLink).toBeFocused();
  await expect(knowledgeHomeLink).toHaveCSS("outline-width", "3px");
  await readerPage.screenshot({ path: "test-results/manual-public-detail.png", fullPage: true });

  ownerPage.once("dialog", (dialog) => dialog.accept());
  await ownerPage.getByRole("button", { name: "Unpublish now" }).click();
  await expect(ownerPage.getByRole("button", { name: "Move to review" })).toBeVisible();

  await readerPage.reload();
  await expect(
    readerPage.getByRole("heading", { level: 1, name: "Document not found" })
  ).toBeVisible();
  await expect(readerPage).toHaveTitle("Document not found | Hyeokpedia");
  const unpublishedSource = await readerPage.content();
  expect(unpublishedSource).not.toContain("Safe publication flow");
  expect(unpublishedSource).not.toContain("PRIVATE-SOURCE-MARKER");

  await readerContext.close();
  await ownerContext.close();
});

test("legacy unlisted and private slugs use the same generic 404", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(page.getByText("Direct-link knowledge")).toHaveCount(0);
  expect(await page.content()).not.toContain("PRIVATE-SOURCE-MARKER");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
  await page.screenshot({ path: "test-results/manual-public-mobile.png", fullPage: true });

  const legacyResponse = await page.goto("/knowledge/direct-link-knowledge");
  expect(legacyResponse?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Document not found" })).toBeVisible();
  expect(await page.content()).not.toContain("Direct-link knowledge");

  const privateResponse = await page.goto("/knowledge/private-source-marker");
  const privateCacheControl = privateResponse?.headers()["cache-control"] ?? "";
  expect(privateCacheControl).toMatch(/no-cache|no-store/);
  expect(privateCacheControl).not.toMatch(/(?:s-maxage|max-age)=[1-9]/);
  await expect(page.getByRole("heading", { level: 1, name: "Document not found" })).toBeVisible();
  const source = await page.content();
  expect(source).not.toContain("PRIVATE-SOURCE-MARKER");
  expect(source).not.toContain("Private draft summary");
});
