import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
});
test("public search submits a literal Korean query and preserves it across pages", async ({
  page,
  request,
}) => {
  await request.post("http://127.0.0.1:18081/api/e2e/catalogue", {
    data: { count: 21, titlePrefix: "한글 100% _ \\" },
  });
  await page.goto("/library");
  await page
    .getByRole("navigation", { name: "Hyeokpedia navigation" })
    .getByRole("link", { name: "Search", exact: true })
    .click();
  await expect(
    page.getByText("검색어를 입력하면 관련 글을 보여드립니다. 예: WebSocket, 쿠키, Docker")
  ).toBeVisible();
  await page.getByRole("searchbox", { name: "공개 글 검색" }).fill("한글 100% _ \\");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  await expect(page.getByRole("heading", { name: "검색 결과 21개" })).toBeVisible();
  await page.getByRole("link", { name: "Next page" }).click();
  await expect(page.getByRole("link", { name: "한글 100% _ \\ 21", exact: true })).toBeVisible();
  expect(new URL(page.url()).searchParams.get("q")).toBe("한글 100% _ \\");
  await page.getByRole("link", { name: "Previous page" }).click();
  await expect(page).toHaveURL((url) => !url.searchParams.has("page"));
  await expect(page).toHaveTitle(/기술 글 검색/);
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? "")
    )
  ).toEqual([]);
  await page.screenshot({ path: "test-results/search-mobile.png", fullPage: true });
});
test("search distinguishes no result, unavailable and retry without leaking private titles", async ({
  page,
  request,
}) => {
  for (const q of ["PRIVATE-SOURCE-MARKER", "Direct-link knowledge", "does-not-exist"]) {
    await page.goto(`/search?q=${encodeURIComponent(q)}`);
    await expect(
      page.getByText("검색 결과가 없습니다. 다른 기술명이나 키워드로 다시 찾아보세요.")
    ).toBeVisible();
    await expect(page.locator("main ol li")).toHaveCount(0);
  }
  await request.post("http://127.0.0.1:18081/api/e2e/catalogue", { data: { unavailable: true } });
  await page.goto("/search?q=Transaction");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("불러오지 못했습니다");
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
  await page.getByRole("button", { name: "다시 시도" }).click();
  await expect(
    page.getByRole("link", { name: "Transaction boundaries", exact: true })
  ).toBeVisible();
  await page.goto("/search?q=Transaction&page=999");
  await page.getByRole("link", { name: "Return to first page" }).click();
  await expect(page).toHaveURL("/search?q=Transaction");
  await page.goto(`/search?q=${"x".repeat(201)}`);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("200자");
});
