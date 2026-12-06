import { expect, test } from "@playwright/test";
import { expandWritingSettings } from "../writing-settings";

const id = "00000000-0000-0000-0000-000000000001";
const articlePath = `/workspace/documents/${id}`;
const apiPath = `/api/workspace/documents/${id}`;

test.beforeEach(async ({ context, request, page }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
  await context.addCookies([
    { name: "KNOWLEDGE_OS_SESSION", value: "e2e", url: "http://127.0.0.1:13000" },
  ]);
  await page.goto(articlePath);
  await expandWritingSettings(page);
});

test("prerequisite selection and ordering are included in the article save", async ({ page }) => {
  const picker = page.getByRole("region", { name: "Prerequisite knowledge" });
  await expect(picker.getByText("No prerequisite articles selected.")).toBeVisible();
  await page.getByLabel(/^본문/).fill("Keep both the body and the prerequisite selection");
  await picker.getByLabel("Find prerequisite articles").fill("Transaction");
  await picker.getByLabel("Find prerequisite articles").press("Enter");
  await picker.getByRole("button", { name: "Add prerequisite Transaction boundaries" }).click();
  await picker.getByLabel("Find prerequisite articles").fill("query plans");
  await picker.getByRole("button", { name: "Search prerequisite articles" }).click();
  await picker
    .getByRole("button", { name: "Add prerequisite Reading database query plans" })
    .click();
  await picker.getByRole("button", { name: "Move Reading database query plans up" }).click();

  const saved = page.waitForResponse(
    (response) => response.url().endsWith(apiPath) && response.request().method() === "PUT"
  );
  await page.getByRole("button", { name: /^(임시저장|수정 저장)$/ }).click();
  const response = await saved;
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON()).toMatchObject({
    contentMarkdown: "Keep both the body and the prerequisite selection",
    links: {
      prerequisiteArticleIds: [
        "00000000-0000-0000-0000-000000000004",
        "00000000-0000-0000-0000-000000000003",
      ],
    },
  });
  await expect(page.getByText(/본문을 저장했습니다/)).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expandWritingSettings(page);
  await expect(
    picker
      .getByRole("list", { name: "Selected prerequisite articles" })
      .getByRole("listitem")
      .first()
  ).toContainText("Reading database query plans");
});

test("a rejected prerequisite change leaves the body and selection available for correction", async ({
  page,
}) => {
  const picker = page.getByRole("region", { name: "Prerequisite knowledge" });
  await page.getByLabel(/^본문/).fill("Keep this body");
  await picker.getByRole("button", { name: "Add prerequisite Transaction boundaries" }).click();
  await page.route(`**${apiPath}`, (route) =>
    route.request().method() === "PUT"
      ? route.fulfill({ status: 409, json: { code: "DOCUMENT_RELATION_CYCLE" } })
      : route.continue()
  );
  const save = page.getByRole("button", { name: /^(임시저장|수정 저장)$/ });
  await save.click();
  await expect(page.getByText(/would create a cycle/)).toBeVisible();
  await expect(page.getByLabel(/^본문/)).toHaveValue("Keep this body");
  await expect(
    picker.getByRole("button", { name: "Remove prerequisite Transaction boundaries" })
  ).toBeEnabled();
  await expect(save).toBeEnabled();
});
