import { expect, test } from "@playwright/test";
const id = "00000000-0000-0000-0000-000000000001";
test.beforeEach(async ({ context, request }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
  await context.addCookies([
    { name: "KNOWLEDGE_OS_SESSION", value: "e2e", url: "http://127.0.0.1:13000" },
  ]);
});

test("related article keyboard selection and ordering preserve dirty body across metadata save", async ({
  page,
}) => {
  await page.goto(`/workspace/documents/${id}`);
  await expect(page.getByText("No related articles selected.")).toBeVisible();
  await page.getByLabel(/^Markdown/).fill("Keep dirty relation body");
  await page.getByLabel("Find related articles").fill("Transaction");
  await page.getByLabel("Find related articles").press("Enter");
  await page
    .getByRole("button", { name: "Add related Transaction boundaries", exact: true })
    .press("Enter");
  await page.getByLabel("Find related articles").fill("query plans");
  await page.getByRole("button", { name: "Search related articles" }).click();
  await page
    .getByRole("button", { name: "Add related Reading database query plans", exact: true })
    .click();
  await page.getByRole("button", { name: "Move Reading database query plans up" }).click();
  await expect(
    page.getByRole("list", { name: "Selected related articles" }).getByRole("listitem").first()
  ).toContainText("Reading database query plans");
  await page.getByRole("button", { name: "Save related links", exact: true }).click();
  await expect(page.getByText(/Related links saved./)).toBeVisible();
  await expect(page.getByLabel(/^Markdown/)).toHaveValue("Keep dirty relation body");
  await page.getByRole("button", { name: "Save revision", exact: true }).click();
  await expect(page.getByText("Saved revision 4.", { exact: true })).toBeVisible();
});

test("related link network, stale revision and session errors preserve selections", async ({
  page,
}) => {
  await page.goto(`/workspace/documents/${id}`);
  await page.getByLabel(/^Markdown/).fill("Preserved relation conflict body");
  await page
    .getByRole("button", { name: "Add related Transaction boundaries", exact: true })
    .click();
  const path = `**/api/workspace/documents/${id}/related`;
  await page.route(path, (route) =>
    route.request().method() === "PUT" ? route.abort() : route.continue()
  );
  await page.getByRole("button", { name: "Save related links", exact: true }).click();
  await expect(
    page.getByText("Could not save related links. Your selections and text remain here.")
  ).toBeVisible();
  await page.unroute(path);
  await page.request.put(`/api/workspace/documents/${id}/related`, {
    data: {
      expectedRevisionNumber: 2,
      targetDocumentIds: ["00000000-0000-0000-0000-000000000004"],
    },
  });
  await page.getByRole("button", { name: "Save related links", exact: true }).click();
  await expect(
    page.getByText(/Latest saved related links: Reading database query plans/)
  ).toBeVisible();
  await page.getByRole("button", { name: "Load latest revision for comparison" }).click();
  await page.getByRole("button", { name: "Keep my draft on latest revision" }).click();
  await page.route(path, (route) =>
    route.fulfill({ status: 401, json: { code: "AUTHENTICATION_REQUIRED" } })
  );
  await page.getByRole("button", { name: "Save related links", exact: true }).click();
  await expect(page.getByRole("region", { name: "Session recovery" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove related Transaction boundaries" })
  ).toBeVisible();
  await expect(page.getByLabel(/^Markdown/)).toHaveValue("Preserved relation conflict body");
});

test("related-only edits warn on leaving and explicit discard restores saved selections", async ({
  page,
}) => {
  await page.goto(`/workspace/documents/${id}`);
  await page
    .getByRole("button", { name: "Add related Transaction boundaries", exact: true })
    .click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "← Documents" }).click();
  await expect(page).toHaveURL(`/workspace/documents/${id}`);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Discard unsaved draft", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Remove related Transaction boundaries" })
  ).toHaveCount(0);
  await expect(page.getByText("No related articles selected.")).toBeVisible();
});
