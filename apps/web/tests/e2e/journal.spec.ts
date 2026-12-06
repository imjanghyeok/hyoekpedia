import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
});
test("Journal collection pagination keeps internal return context and external canonical privacy", async ({
  page,
  request,
  browser,
}) => {
  await request.post("http://127.0.0.1:18081/api/e2e/journal", { data: { count: 21 } });
  await page.goto("/journal?collection=blogdev");
  await page.getByRole("link", { name: "다음 회고 페이지" }).click();
  await expect(page).toHaveURL("/journal?collection=blogdev&page=1");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "http://127.0.0.1:13000/journal?collection=blogdev&page=1"
  );
  await page.getByRole("link", { name: "Transaction boundaries", exact: true }).click();
  await expect(page.locator("footer").getByRole("link")).toHaveAttribute(
    "href",
    "/journal?collection=blogdev&page=1"
  );
  await expect(page.getByRole("heading", { name: "관련 회고와 원문" })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "http://127.0.0.1:13000/knowledge/transaction-boundaries"
  );
  await page.locator("footer").getByRole("link").click();
  const external = page.getByRole("link", { name: "Synthetic story 21", exact: true });
  await expect(external).toHaveAttribute("href", "https://synthetic.tistory.com/21");
  await expect(external).toHaveAttribute("rel", /noreferrer/);
  await page.route("https://synthetic.tistory.com/21", (route) =>
    route.fulfill({ contentType: "text/html", body: "Synthetic external destination" })
  );
  const outgoing = page.waitForRequest("https://synthetic.tistory.com/21");
  await external.click();
  expect((await outgoing).headers().referer).toBeUndefined();
  const plain = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: "http://127.0.0.1:13000",
  });
  try {
    const tab = await plain.newPage();
    await tab.goto("/journal?collection=blogdev&page=1");
    await expect(tab.getByRole("link", { name: "Synthetic story 21", exact: true })).toBeVisible();
  } finally {
    await plain.close();
  }
});
test("mixed home shows both source kinds and Journal failure does not block native reading", async ({
  page,
  request,
}) => {
  await request.post("http://127.0.0.1:18081/api/e2e/journal", { data: { count: 1 } });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "최근 작업" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Synthetic story 1 ↗", exact: true })
  ).toHaveAttribute("href", "https://synthetic.tistory.com/1");
  await expect(
    page.getByRole("link", { name: "Reading database query plans", exact: true })
  ).toBeVisible();
  await request.post("http://127.0.0.1:18081/api/e2e/journal", { data: { unavailable: true } });
  await page.reload();
  await expect(page.getByText(/통합 최근 작업을 불러오지/)).toBeVisible();
  await page.getByRole("link", { name: "Reading database query plans", exact: true }).click();
  await expect(
    page
      .locator("article > header")
      .getByRole("heading", { name: "Reading database query plans", exact: true })
  ).toBeVisible();
  await expect(page.getByText(/관련 회고를 불러오지/)).toBeVisible();
  await page.goto("/journal");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("회고 목록을 불러오지");
  await expect(page.getByText("이 목록에 공개된 회고가 없습니다.")).toHaveCount(0);
});
test("Journal empty, invalid, stale, mobile keyboard and accessibility states are usable", async ({
  page,
  request,
}) => {
  await page.goto("/journal?collection=unknown");
  await expect(page.getByText("이 목록에 공개된 회고가 없습니다.")).toBeVisible();
  await page.goto("/journal?collection=a&collection=b");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "collection 주소가 올바르지"
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await request.post("http://127.0.0.1:18081/api/e2e/journal", { data: { count: 1 } });
  await page.goto("/journal?page=9&collection=blogdev");
  await page.getByRole("link", { name: "회고 첫 페이지로" }).click();
  await page.setViewportSize({ width: 375, height: 812 });
  const link = page.getByRole("link", { name: "Transaction boundaries", exact: true });
  await link.focus();
  await expect(link).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.filter((item) =>
      ["serious", "critical"].includes(item.impact ?? "")
    )
  ).toEqual([]);
  await page.screenshot({ path: "test-results/journal-mobile.png", fullPage: true });
  await link.press("Enter");
  await expect(page.locator("footer").getByRole("link")).toHaveAttribute(
    "href",
    "/journal?collection=blogdev"
  );
});
