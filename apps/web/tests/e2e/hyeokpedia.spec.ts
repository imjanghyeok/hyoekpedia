import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
});

test("Hyeokpedia exposes only public volumes across desktop, dark, and mobile layouts", async ({
  page,
}) => {
  await page.goto("/main");
  await expect(page.getByRole("link", { name: "Hyeokpedia home" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Hyeokpedia navigation" })).toContainText(
    "Journal"
  );
  await expect(page.getByRole("heading", { name: "최근 작업" })).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "Transaction boundaries" }).last()
  ).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(
    accessibility.violations.filter((violation) =>
      ["serious", "critical"].includes(violation.impact ?? "")
    )
  ).toEqual([]);

  const focusableReaderControls = [
    page.getByRole("link", { name: "Hyeokpedia home" }),
    page
      .getByRole("navigation", { name: "Hyeokpedia navigation" })
      .getByRole("link", { name: "Main", exact: true }),
    page.getByRole("button", { name: "Use dark theme" }),
    page.locator('[aria-labelledby="daily-word-heading"]').getByRole("link").first(),
    page.getByRole("heading", { level: 3, name: "Reading database query plans" }).getByRole("link"),
  ];
  for (const control of focusableReaderControls) {
    for (
      let index = 0;
      index < 24 && !(await control.evaluate((element) => element === document.activeElement));
      index += 1
    ) {
      await page.keyboard.press("Tab");
    }
    await expect(control).toBeFocused();
    await expect(control).toHaveCSS("outline-width", "3px");
  }
  expect(await page.content()).not.toContain("PRIVATE-SOURCE-MARKER");
  await page.screenshot({ path: "test-results/hyeokpedia-home-light.png", fullPage: true });

  await page.getByRole("button", { name: "Use dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({ path: "test-results/hyeokpedia-home-dark.png", fullPage: true });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
  await page.screenshot({ path: "test-results/hyeokpedia-home-mobile.png", fullPage: true });
});
