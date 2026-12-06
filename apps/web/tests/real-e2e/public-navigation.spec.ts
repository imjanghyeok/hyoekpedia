import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("public menus explain their purpose and remain usable on mobile, dark, enlarged and no-JS views", async ({
  page,
  browser,
}) => {
  const pages = [
    ["Library", "/library", "주제로 찾아 읽기"],
    ["Journal", "/journal", "질문에서 시작하는 글"],
    ["Dictionary", "/dictionary", "개념과 용어를 찾아 읽기"],
    ["Series", "/reading-paths", "시리즈로 차례대로 읽기"],
    ["Index", "/index", "용어와 키워드로 찾아 읽기"],
    ["Search", "/search", "궁금한 기술 찾아보기"],
    ["Visuals", "/visuals", "그림으로 따라가는 기술의 흐름"],
    ["Projects", "/projects", "만들고 배운 것들"],
    ["About", "/about", "임장혁"],
  ];
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/library");
  for (const [label, url, title] of pages) {
    const menu = page.getByRole("navigation", { name: "Hyeokpedia navigation" });
    await menu.getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${url}$`));
    await expect(page.locator("main h1")).toHaveText(title);
    await expect(menu.getByRole("link", { name: label, exact: true })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(
      await page.locator("main h1").evaluate((e) => e.getBoundingClientRect().left)
    ).toBeGreaterThanOrEqual(15);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false
    );
    expect(
      (await new AxeBuilder({ page }).analyze()).violations.filter((v) =>
        ["serious", "critical"].includes(v.impact ?? "")
      )
    ).toEqual([]);
  }
  for (const width of [320, 390, 820, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const menu = page.getByRole("navigation", { name: "Hyeokpedia navigation" });
    const links = menu.getByRole("link");
    await expect(links).toHaveCount(pages.length);
    const sizes = await links.evaluateAll((items) =>
      items.map((item) => ({
        font: getComputedStyle(item).fontSize,
        height: item.getBoundingClientRect().height,
        display: getComputedStyle(item).display,
      }))
    );
    expect(new Set(sizes.map((item) => item.font)).size).toBe(1);
    expect(sizes.every((item) => item.height >= 44 && item.display !== "none")).toBe(true);
    for (let index = 0; index < pages.length; index++) await expect(links.nth(index)).toBeVisible();
    await links.first().focus();
    for (let index = 1; index < pages.length; index++) {
      await page.keyboard.press("Tab");
      await expect(links.nth(index)).toBeFocused();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/equal-menu-390.png", fullPage: false });
  // A hard navigation must hydrate About under the actual request CSP as well.
  const aboutResponse = await page.goto("/about");
  const csp = aboutResponse?.headers()["content-security-policy"] ?? "";
  const nonce = csp.match(/nonce-([^']+)/)?.[1];
  expect(nonce).toBeTruthy();
  expect(
    await page
      .locator("script[src]")
      .first()
      .evaluate((e) => (e as HTMLScriptElement).nonce)
  ).toBe(nonce);
  await page.getByRole("button", { name: "Use dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await expect(page.locator("main h1")).toBeVisible();
  const plain = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    javaScriptEnabled: false,
  });
  try {
    const tab = await plain.newPage();
    await tab.goto("/visuals");
    await expect(tab.locator("main h1")).toHaveText(pages[6][2]);
    await expect(tab.getByText("애니메이션 재생은 제공하지")).toHaveCount(0);
    await expect(
      tab.getByRole("navigation", { name: "Hyeokpedia navigation" }).getByRole("link")
    ).toHaveCount(pages.length);
    const favicon = await tab.request.get("/favicon.ico");
    expect(favicon.status()).toBe(200);
    const bytes = await favicon.body();
    expect(bytes.readUInt16LE(2)).toBe(1);
    expect(bytes.readUInt16LE(4)).toBe(3);
  } finally {
    await plain.close();
  }
});
