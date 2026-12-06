import { expect, test } from "@playwright/test";
const id = "00000000-0000-0000-0000-000000000001";
test.beforeEach(async ({ context, request }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
  await context.addCookies([
    { name: "KNOWLEDGE_OS_SESSION", value: "e2e", url: "http://127.0.0.1:13000" },
  ]);
});

test("tag saves preserve dirty text while advancing its expected revision", async ({ page }) => {
  await page.goto(`/workspace/documents/${id}`);
  await page.getByLabel(/^Markdown/).fill("Unsaved body must survive tag updates");
  await page.getByLabel("New tag", { exact: true }).fill("Backend");
  await page.getByLabel("New tag", { exact: true }).press("Enter");
  await page.getByRole("button", { name: "Save tags", exact: true }).click();
  await expect(page.getByText(/Tags saved. Unsaved document text remains here/)).toBeVisible();
  await expect(page.getByLabel(/^Markdown/)).toHaveValue("Unsaved body must survive tag updates");
  expect(
    (await (await page.request.get(`/api/workspace/documents/${id}`)).json()).contentMarkdown
  ).not.toBe("Unsaved body must survive tag updates");
  await page.getByRole("button", { name: "Save revision", exact: true }).click();
  await expect(page.getByText("Saved revision 4.", { exact: true })).toBeVisible();
});

test("network, session and revision conflicts preserve selected tags and body", async ({
  page,
}) => {
  await page.goto(`/workspace/documents/${id}`);
  await page.getByLabel(/^Markdown/).fill("Retain tag conflict body");
  await page.getByLabel("New tag", { exact: true }).fill("My tag");
  await page.getByRole("button", { name: "Add tag", exact: true }).click();
  const path = `**/api/workspace/documents/${id}/tags`;
  await page.route(path, (route) =>
    route.request().method() === "PUT" ? route.abort() : route.continue()
  );
  await page.getByRole("button", { name: "Save tags", exact: true }).click();
  await expect(
    page.getByText("Could not save tags. Your selected tags and document draft remain here.")
  ).toBeVisible();
  await page.unroute(path);
  await page.request.put(`/api/workspace/documents/${id}/tags`, {
    data: { expectedRevisionNumber: 2, tags: ["Other tag"] },
  });
  await page.getByRole("button", { name: "Save tags", exact: true }).click();
  await expect(page.getByText(/Latest saved tags: Other tag/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove tag My tag" })).toBeVisible();
  await expect(page.getByLabel(/^Markdown/)).toHaveValue("Retain tag conflict body");
  await page.getByRole("button", { name: "Load latest revision for comparison" }).click();
  await page.getByRole("button", { name: "Keep my draft on latest revision" }).click();
  await page.route(path, (route) =>
    route.fulfill({ status: 401, json: { code: "AUTHENTICATION_REQUIRED" } })
  );
  await page.getByRole("button", { name: "Save tags", exact: true }).click();
  await expect(page.getByRole("region", { name: "Session recovery" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove tag My tag" })).toBeVisible();
  await expect(page.getByLabel(/^Markdown/)).toHaveValue("Retain tag conflict body");
});

test("tag-only drafts warn on navigation and explicit discard clears selections", async ({
  page,
}) => {
  await page.goto(`/workspace/documents/${id}`);
  await page.getByLabel("New tag", { exact: true }).fill("Unsaved tag only");
  await page.getByRole("button", { name: "Add tag", exact: true }).click();
  await expect(page.getByText(/Unsaved tag changes/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Save revision", exact: true })).toBeDisabled();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "← Documents" }).click();
  await expect(page).toHaveURL(`/workspace/documents/${id}`);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Discard unsaved draft", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove tag Unsaved tag only" })).toHaveCount(0);
  await expect(page.getByText(/Unsaved tag changes/)).toHaveCount(0);
});

test("discarding a conflicted draft also restores latest saved tags", async ({ page }) => {
  await page.goto(`/workspace/documents/${id}`);
  await page.getByLabel("New tag", { exact: true }).fill("Local tag");
  await page.getByRole("button", { name: "Add tag", exact: true }).click();
  await page.request.put(`/api/workspace/documents/${id}/tags`, {
    data: { expectedRevisionNumber: 2, tags: ["Server tag"] },
  });
  await page.getByRole("button", { name: "Save tags", exact: true }).click();
  await expect(page.getByText(/Latest saved tags: Server tag/)).toBeVisible();
  await page.getByRole("button", { name: "Load latest revision for comparison" }).click();
  await page.getByRole("button", { name: "Discard my draft and use latest revision" }).click();
  await expect(page.getByRole("button", { name: "Remove tag Server tag" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove tag Local tag" })).toHaveCount(0);
  await expect(page.getByText(/Unsaved tag changes/)).toHaveCount(0);
});
