import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

test("owner starts writing from the blog while anonymous readers have no author actions", async ({
  page,
  browser,
}) => {
  const reader = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  const publicPage = await reader.newPage();
  await publicPage.goto("/library");
  await expect(publicPage.getByRole("navigation", { name: "내 블로그 관리" })).toHaveCount(0);
  await login(page);
  await page.goto("/library");
  const actions = page.getByRole("navigation", { name: "내 블로그 관리" });
  await expect(actions).toBeVisible();
  for (const width of [820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const publicNavigation = await page
      .getByRole("navigation", { name: "Hyeokpedia navigation" })
      .boundingBox();
    const ownerNavigation = await actions.boundingBox();
    expect(publicNavigation).not.toBeNull();
    expect(ownerNavigation).not.toBeNull();
    expect(ownerNavigation!.y).toBeGreaterThanOrEqual(
      publicNavigation!.y + publicNavigation!.height
    );
  }
  await page.setViewportSize({ width: 820, height: 900 });
  await actions.getByRole("link", { name: "새 글 작성", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/write$/);
  await expect(page.getByRole("heading", { name: "새 글 작성", exact: true })).toBeVisible();
  await expect(page.getByLabel(/^본문/)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "글 종류", exact: true })).not.toBeVisible();
  await page.getByRole("button", { name: "모든 설정 펼치기", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "글 종류", exact: true })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "글 정리 단계", exact: true })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "작성 상태", exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "설정 접기", exact: true }).click();
  await page.getByLabel(/^제목/).fill("Blog authoring private QA");
  await page.getByLabel(/^(?:Markdown|본문)/).fill("## Owner draft from the blog");
  const publicMenu = page
    .getByRole("navigation", { name: "Hyeokpedia navigation" })
    .locator("details");
  let blockedNavigation = false;
  page.once("dialog", async (dialog) => {
    blockedNavigation = dialog.type() === "beforeunload";
    await dialog.dismiss();
  });
  await publicMenu.locator("summary").click();
  await publicMenu.getByRole("link", { name: "Library", exact: true }).click();
  expect(blockedNavigation).toBe(true);
  await expect(page).toHaveURL(/\/workspace\/write$/);
  await expect(page.getByLabel(/^제목/)).toHaveValue("Blog authoring private QA");
  await page
    .getByRole("button", { name: /^(?:Create private document|초안 저장|임시저장)$/ })
    .click();
  await expect(page).toHaveURL(/\/workspace\/write\/[a-f0-9-]+$/);
  const id = new URL(page.url()).pathname.split("/").pop();
  await page.goto(`/workspace/documents/${id}`);
  await expect(page.getByLabel(/^본문/)).toBeVisible();
  await expect(page.getByLabel(/^제목/)).toHaveValue("Blog authoring private QA");
  await expect(page.getByRole("combobox", { name: "글 종류", exact: true })).not.toBeVisible();
  await page.getByLabel(/^본문/).fill("Existing route unsaved body");
  let existingRouteBlocked = false;
  page.once("dialog", async (dialog) => {
    existingRouteBlocked = dialog.type() === "beforeunload";
    await dialog.dismiss();
  });
  await publicMenu.locator("summary").click();
  await publicMenu.getByRole("link", { name: "Library", exact: true }).click();
  expect(existingRouteBlocked).toBe(true);
  await expect(page).toHaveURL(new RegExp(`/workspace/documents/${id}$`));
  await expect(page.getByLabel(/^본문/)).toHaveValue("Existing route unsaved body");
  const publicList = await (await reader.request.get("/api/public/documents?size=100")).text();
  expect(publicList).not.toContain("Blog authoring private QA");
  await reader.close();
});
