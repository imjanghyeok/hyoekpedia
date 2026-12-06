import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
  await request.post("http://127.0.0.1:18081/api/e2e/sky-relations");
});

test("public night sky supports selection, keyboard, zoom, mobile and font privacy", async ({
  page,
}) => {
  const errors: string[] = [],
    remoteFonts: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(request.url()))
      remoteFonts.push(request.url());
  });
  await page.goto("/main");
  await expect(
    page.getByRole("heading", { level: 1, name: "연결된 지식을 관측하다." })
  ).toBeVisible();
  const canvas = page.getByRole("img", { name: /입체 지식의 우주/ });
  await expect(canvas).toHaveAttribute("data-ready", "true");
  await page.locator("details[data-sky-links] summary").click();
  await page
    .locator("details[data-sky-links]")
    .getByRole("button", { name: "관측: Reading database query plans", exact: true })
    .click();
  await expect(page.locator("h2[aria-live] a")).toHaveAttribute(
    "href",
    "/knowledge/reading-query-plans"
  );
  await canvas.focus();
  const beforeRotation = await canvas.evaluate((element) =>
    (element as HTMLCanvasElement).toDataURL()
  );
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL()))
    .not.toBe(beforeRotation);
  await page.keyboard.press("+");
  await expect(canvas).toHaveAttribute("data-zoom", "1.20");
  const layout = await page.evaluate(() => {
    const sky = document
      .querySelector('section[aria-labelledby="sky-title"]')!
      .getBoundingClientRect();
    const nav = document
      .querySelector('nav[aria-label="Hyeokpedia navigation"]')!
      .getBoundingClientRect();
    const reading = document.querySelector("#from-library")!.getBoundingClientRect();
    return {
      fullWidth: sky.width === innerWidth,
      belowNav: sky.top >= nav.bottom,
      gap: reading.top - sky.bottom,
    };
  });
  expect(layout).toEqual({ fullWidth: true, belowNav: true, gap: 0 });
  await expect(page.locator("select")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "오른쪽으로 회전" })).toHaveCount(0);
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(
    accessibility.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
  ).toEqual([]);
  expect(await page.content()).not.toContain("PRIVATE-SOURCE-MARKER");
  expect(await page.content()).not.toContain("Direct-link knowledge");
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('16px "Gowun Batang"', "지식"))).toBe(true);
  await page.screenshot({ path: "test-results/constellation-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(canvas).toHaveAttribute("data-ready", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
  await page.screenshot({ path: "test-results/constellation-mobile.png", fullPage: true });
  expect(errors).toEqual([]);
  expect(remoteFonts).toEqual([]);
});

test("SSR remains a real link projection with JavaScript disabled", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/main");
  await expect(page.getByRole("img", { name: "공개 지식의 우주" })).toBeVisible();
  await page.locator("details[data-sky-links] summary").click();
  await expect(page.locator("details[data-sky-links] a")).toHaveCount(5);
  await page.locator("details[data-sky-links] a").first().click();
  await expect(page).toHaveURL(/\/knowledge\//);
  await context.close();
});

test("an unavailable graph does not remove the public reading recovery path", async ({
  page,
  request,
}) => {
  await request.post("http://127.0.0.1:18081/api/e2e/catalogue", { data: { unavailable: true } });
  await page.goto("/main");
  await expect(page.getByText("별자리를 불러오지 못했습니다.", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "글 목록으로 ↓" })).toBeVisible();
});

test("a small collection stays in one public galaxy and returns through the overview", async ({
  page,
  request,
}) => {
  // ADR0026/#416 replaced the old 200-item observation-page contract.
  await request.post("http://127.0.0.1:18081/api/e2e/catalogue", { data: { count: 205 } });
  await page.goto("/main");
  await expect(page.locator("details[data-sky-links] a")).toHaveCount(205);
  await page.locator("details[data-sky-links] summary").click();
  await page.locator("details[data-sky-links] button").nth(204).click();
  await expect(page.locator("h2[aria-live] a")).toBeVisible();
  await page.getByRole("link", { name: "전체 하늘로", exact: true }).click();
  await expect(page).toHaveURL(/sky=all/);
  await expect(page.locator('#observatory a[href^="/main?galaxy="]')).toHaveCount(1);
  await page.locator('#observatory a[href^="/main?galaxy="]').click();
  await expect(page).toHaveURL(/galaxy=/);
  await expect(page.locator("details[data-sky-links] a")).toHaveCount(205);
});

test("introduction stays anchored while observation details expand and change", async ({
  page,
}) => {
  for (const width of [1080, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/main");
    await expect(page.locator('canvas[data-ready="true"]')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const titlePosition = () =>
      page.locator("#sky-title").evaluate((element) => {
        const box = element.getBoundingClientRect();
        return { x: box.x, y: box.y + window.scrollY };
      });
    const before = await titlePosition();
    const list = page.locator("details[data-sky-links]");
    for (const index of [0, 4, 1]) {
      await list.locator("summary").click();
      expect(await titlePosition()).toEqual(before);
      await list.getByRole("button").nth(index).click();
      await expect(list).not.toHaveAttribute("open", "");
      expect(await titlePosition()).toEqual(before);
      await expect(page.locator("h2[aria-live] a")).toBeVisible();
    }
  }
});
