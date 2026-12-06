import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
});
for (const [path, size] of [
  ["/library", 24],
  ["/index", 50],
] as const) {
  test(`${path} pages through public notes and recovers from a stale page`, async ({
    page,
    request,
  }) => {
    await request.post("http://127.0.0.1:18081/api/e2e/catalogue", { data: { count: 51 } });
    await page.goto(path);
    await expect(page.getByText("1–24 / 51", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("link", { name: `Catalogue note ${size}`, exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: `Catalogue note ${size + 1}`, exact: true })
    ).toHaveCount(0);
    await page.getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL(`${path}?page=1`);
    await expect(
      page.getByRole("link", { name: `Catalogue note ${size + 1}`, exact: true })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Catalogue note 1", exact: true })).toHaveCount(0);
    expect(await page.content()).not.toContain("PRIVATE-SOURCE-MARKER");
    expect(await page.content()).not.toContain("Direct-link knowledge");
    await page.getByRole("link", { name: "Previous page" }).click();
    await expect(page).toHaveURL(path);
    await page.goto(`${path}?page=999`);
    await expect(page.getByText("No public notes yet.", { exact: true })).toHaveCount(0);
    await page.getByRole("link", { name: "Return to first page" }).click();
    await expect(page).toHaveURL(path);
    await page.setViewportSize({ width: 375, height: 812 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
    await page.screenshot({
      path: `test-results/catalogue-${path.slice(1)}-mobile.png`,
      fullPage: true,
    });
    const accessibility = await new AxeBuilder({ page }).analyze();
    expect(
      accessibility.violations.filter((violation) =>
        ["serious", "critical"].includes(violation.impact ?? "")
      )
    ).toEqual([]);
  });
}
test("empty, one-note and unavailable collections have distinct states", async ({
  page,
  request,
}) => {
  await request.post("http://127.0.0.1:18081/api/e2e/catalogue", { data: { count: 0 } });
  for (const path of ["/", "/library", "/index"]) {
    await page.goto(path);
    await expect(
      page.getByText(
        path === "/"
          ? "No public notes yet."
          : path === "/library"
            ? "콘텐츠 준비 중"
            : "아직 공개된 지식 글이 없습니다.",
        { exact: true }
      )
    ).toBeVisible();
    await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  }
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
  await request.post("http://127.0.0.1:18081/api/e2e/catalogue", { data: { count: 1 } });
  await page.goto("/");
  await expect(page.locator("#featured-heading")).toBeVisible();
  await expect(page.getByText("No public notes yet.", { exact: true })).toHaveCount(0);
  for (const path of ["/", "/library", "/index"]) {
    await request.post("http://127.0.0.1:18081/api/e2e/catalogue", { data: { unavailable: true } });
    await page.goto(path);
    await expect(page.locator("main").getByRole("alert")).toContainText(
      path === "/" ? "temporarily unavailable" : "불러오지 못했습니다"
    );
    await expect(
      page.getByRole("link", { name: path === "/" ? "Try again" : "다시 시도" })
    ).toBeVisible();
    await expect(page.getByText("No public notes yet.", { exact: true })).toHaveCount(0);
    await request.post("http://127.0.0.1:18081/api/e2e/reset");
    await page.getByRole("link", { name: path === "/" ? "Try again" : "다시 시도" }).click();
    await expect(
      page.getByRole("link", { name: "Transaction boundaries", exact: true }).first()
    ).toBeVisible();
  }
});
