import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("public navigation reaches a recoverable unavailable reading path catalogue on mobile and without JavaScript", async ({
  page,
  browser,
}) => {
  await page.request.post("http://127.0.0.1:18081/api/e2e/reset");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const entry = page
    .getByRole("navigation", { name: "Hyeokpedia navigation" })
    .getByRole("link", { name: "Reading paths" });
  await entry.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/reading-paths");
  await expect(page.getByRole("heading", { name: "주제에 맞춰 차례로 읽기" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("불러오지 못했습니다");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.filter((item) =>
      ["serious", "critical"].includes(item.impact ?? "")
    )
  ).toEqual([]);
  await page.screenshot({
    path: "test-results/reading-path-navigation-mobile.png",
    fullPage: true,
  });
  const noJs = await browser.newContext({ javaScriptEnabled: false });
  try {
    const reader = await noJs.newPage();
    await reader.goto("http://127.0.0.1:13000/reading-paths");
    await expect(reader.getByRole("link", { name: "지식 목록", exact: true })).toHaveAttribute(
      "href",
      "/library"
    );
  } finally {
    await noJs.close();
  }
});
