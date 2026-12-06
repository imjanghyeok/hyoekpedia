import { expect, test } from "@playwright/test";
import { login } from "./owner-login";
test("owner creates edits reloads and archives a private project without public exposure", async ({
  page,
  browser,
}) => {
  await login(page);
  await page.goto("/workspace/projects/new");
  await page.getByLabel("이름", { exact: true }).fill("Synthetic portfolio project");
  await page.getByLabel("고정 주소", { exact: true }).fill("synthetic-portfolio-project");
  await page.getByLabel("목적과 요약", { exact: true }).fill("Synthetic test purpose");
  await page
    .getByLabel("맡은 역할", { exact: true })
    .fill("Synthetic owner role, no achievement claims");
  await page.getByLabel("시작일", { exact: true }).fill("2020-01-01");
  await page.getByLabel("종료일", { exact: true }).fill("2020-02-01");
  await page.getByRole("button", { name: "프로젝트 저장", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("작업본을 저장");
  const href = await page.getByRole("link", { name: "저장된 프로젝트 열기" }).getAttribute("href");
  await page.getByLabel("목적과 요약", { exact: true }).fill("Edited purpose");
  await page.getByRole("button", { name: "프로젝트 저장", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("작업본을 저장");
  await page.goto(href!);
  await expect(page.getByLabel("목적과 요약", { exact: true })).toHaveValue("Edited purpose");
  await expect(page.getByLabel("고정 주소", { exact: true })).toBeDisabled();
  const anonymous = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  try {
    expect(
      (await anonymous.request.get(href!.replace("/workspace/", "/api/workspace/"))).status()
    ).toBe(401);
    expect(
      (await anonymous.request.get("/api/public/projects/synthetic-portfolio-project")).status()
    ).toBe(404);
  } finally {
    await anonymous.close();
  }
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "프로젝트 보관", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("보관했습니다");
  await expect(page.getByLabel("이름", { exact: true })).toBeDisabled();
  await page.goto("/workspace/projects");
  await expect(
    page.getByRole("link", { name: "Synthetic portfolio project", exact: true })
  ).toBeVisible();
  await expect(page.getByText("보관됨", { exact: false })).toBeVisible();
});
