import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
  await request.post("http://127.0.0.1:18081/api/e2e/catalogue", {
    data: { count: 55, tag: "topic" },
  });
});
for (const [path, title] of [
  ["/library?page=1", "Catalogue note 25"],
  ["/index?page=1", "Catalogue note 51"],
  ["/search?q=Catalogue&tag=topic&page=1", "Catalogue note 21"],
]) {
  test(`explicit return preserves ${path} through back, forward, reload and a new tab`, async ({
    page,
    context,
  }) => {
    await page.goto(path);
    await page.evaluate(() => {
      Object.assign(window, { readingDocumentMarker: true });
    });
    await page.getByRole("link", { name: title, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    expect(await page.evaluate(() => "readingDocumentMarker" in window)).toBe(false);
    const articleUrl = page.url();
    await expect(page.locator("footer").getByRole("link")).toHaveAttribute("href", path);
    expect(await page.locator('link[rel="canonical"]').getAttribute("href")).not.toContain(
      "returnTo"
    );
    expect(await page.locator('meta[property="og:url"]').getAttribute("content")).not.toContain(
      "returnTo"
    );
    await page.goBack();
    await expect(page).toHaveURL(path);
    await page.goForward();
    await expect(page).toHaveURL(articleUrl);
    await page.reload();
    await expect(page.locator("footer").getByRole("link")).toHaveAttribute("href", path);
    const newTab = await context.newPage();
    await newTab.goto(articleUrl);
    await newTab.locator("footer").getByRole("link").click();
    await expect(newTab).toHaveURL(path);
    await expect(newTab.getByRole("link", { name: title, exact: true })).toBeVisible();
    await newTab.close();
  });
}

test("direct or unsafe context falls back while stale and unavailable lists stay recoverable", async ({
  page,
  request,
}) => {
  for (const suffix of [
    "",
    "?returnTo=https%3A%2F%2Fevil.test",
    "?returnTo=%2Fworkspace",
    "?returnTo=%2Fsearch%3Ftoken%3Dsecret",
  ]) {
    await page.goto(`/knowledge/catalogue-note-1${suffix}`);
    await expect(page.locator("footer").getByRole("link")).toHaveAttribute("href", "/library");
  }
  await page.goto("/library?page=invalid");
  await page.getByRole("link", { name: "Catalogue note 1", exact: true }).click();
  await expect(page.locator("footer").getByRole("link")).toHaveAttribute("href", "/library");
  await page.goto("/index?page=1");
  await page.getByRole("link", { name: "Catalogue note 51", exact: true }).click();
  await request.post("http://127.0.0.1:18081/api/e2e/catalogue", { data: { count: 1 } });
  await page.locator("footer").getByRole("link").click();
  await expect(page).toHaveURL("/index?page=1");
  await page.getByRole("link", { name: "Return to first page" }).click();
  await expect(page).toHaveURL("/index");
  await page.getByRole("link", { name: "Catalogue note 1", exact: true }).click();
  await request.post("http://127.0.0.1:18081/api/e2e/catalogue", { data: { unavailable: true } });
  await page.locator("footer").getByRole("link").click();
  await expect(page.locator("main").getByRole("alert")).toContainText("불러오지 못했습니다");
});

test("long reader supports current-section, keyboard heading focus, mobile and enlarged text without overlay", async ({
  page,
  request,
  browser,
}) => {
  await request.post("http://127.0.0.1:18081/api/e2e/catalogue", {
    data: { count: 1, longReader: true },
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/knowledge/catalogue-note-1");
  const nav = page.getByRole("navigation", { name: "글 목차" });
  await expect(nav.locator("details")).not.toHaveAttribute("open");
  await nav.locator("summary").press("Enter");
  await expect(nav.getByRole("link")).toHaveCount(40);
  const selected = nav.getByRole("link", { name: "Synthetic section 20", exact: true });
  await selected.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#section-20")).toBeFocused();
  await expect(selected).toHaveAttribute("aria-current", "location");
  await expect(page.getByRole("link", { name: /목차로 돌아가기/ })).toHaveCount(0);
  await page.locator("#article-contents").scrollIntoViewIfNeeded();
  await page.locator("#article-contents").click();
  await expect(selected).not.toBeVisible();
  await page
    .locator("#section-30")
    .evaluate((element) => element.scrollIntoView({ block: "start" }));
  await expect
    .poll(() =>
      nav
        .getByRole("link", { name: "Synthetic section 30", exact: true, includeHidden: true })
        .getAttribute("aria-current")
    )
    .toBe("location");
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? "")
    )
  ).toEqual([]);
  await page.screenshot({
    path: "test-results/long-reader-mobile-200-percent-text.png",
    fullPage: false,
  });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "코드 1 복사" }).click();
  await expect(page.getByRole("status")).toHaveText("코드 1을 복사했습니다.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    await page.locator("pre code").textContent()
  );
  await expect(page.locator("pre")).toHaveAttribute("tabindex", "0");
  await expect(page.locator("table")).toHaveAttribute("tabindex", "0");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "";
    document.documentElement.style.zoom = "2";
  });
  await page.locator("#article-contents").scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
  expect(await nav.evaluate((element) => getComputedStyle(element).position)).toBe("static");
  await page.screenshot({
    path: "test-results/long-reader-desktop-200-percent-zoom.png",
    fullPage: false,
  });
  const plainContext = await browser.newContext({ javaScriptEnabled: false });
  const plain = await plainContext.newPage();
  await plain.goto(
    "http://127.0.0.1:13000/knowledge/catalogue-note-1?returnTo=%2Findex%3Fpage%3D1"
  );
  await expect(plain.locator("#section-40")).toContainText("Synthetic section 40");
  await expect(plain.locator("pre code")).toContainText("const safe");
  await expect(plain.locator("footer").getByRole("link")).toHaveAttribute("href", "/index?page=1");
  await plainContext.close();
});

test("context never becomes an external navigation referrer", async ({ page }) => {
  let referer: string | undefined;
  await page.route("https://example.com/**", (route) => {
    referer = route.request().headers()["referer"];
    return route.fulfill({ body: "Synthetic external destination", contentType: "text/html" });
  });
  await page.goto("/knowledge/catalogue-note-1?returnTo=%2Fsearch%3Fq%3Dcontext-private-marker");
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
  await page.getByRole("link", { name: "Engineering reference" }).click();
  await expect(page).toHaveURL("https://example.com/");
  expect(referer).toBeUndefined();
});

test("reading series cards align and wrap long titles on mobile, enlarged text and without JavaScript", async ({
  page,
  request,
  browser,
}) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reading-series");
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const selected of [false, true]) {
      await page.goto(
        `/knowledge/catalogue-note-2${selected ? "?readingPath=synthetic-series" : ""}`
      );
      const nav = page.getByRole("navigation", { name: "현재 글의 읽기 경로" });
      await expect(
        nav.getByRole("link", { name: "Synthetic reading series", exact: true })
      ).toHaveCount(1);
      if (selected) {
        await expect(nav).toContainText("2 / 3 단계");
        await expect(nav.getByRole("link", { name: /^다음:/ })).toHaveAttribute(
          "href",
          "/knowledge/catalogue-note-3?readingPath=synthetic-series"
        );
      } else {
        await expect(nav.getByRole("link", { name: /^다음:/ })).toHaveCount(0);
      }
      for (const size of ["100%", "200%"]) {
        await page.evaluate((value) => {
          document.documentElement.style.fontSize = value;
        }, size);
        const bounds = await nav.evaluate((element) => {
          const article = document.querySelector("article")!.getBoundingClientRect();
          const bounds = element.getBoundingClientRect();
          const links = [...element.querySelectorAll("a")].map((link) => {
            const box = link.getBoundingClientRect();
            const walker = document.createTreeWalker(link, NodeFilter.SHOW_TEXT);
            const lines = [];
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              if (!node.textContent?.trim() || node.parentElement?.closest('[aria-hidden="true"]'))
                continue;
              const range = document.createRange();
              range.selectNodeContents(node);
              lines.push(
                ...[...range.getClientRects()].map((r) => ({ left: r.left, right: r.right }))
              );
            }
            return { left: box.left, right: box.right, lines };
          });
          return {
            articleLeft: article.left,
            articleWidth: article.width,
            left: bounds.left,
            width: bounds.width,
            links,
          };
        });
        expect(Math.abs(bounds.left - bounds.articleLeft)).toBeLessThan(1);
        expect(Math.abs(bounds.width - bounds.articleWidth)).toBeLessThan(1);
        for (const link of bounds.links)
          for (const line of link.lines) {
            expect(line.left).toBeGreaterThanOrEqual(link.left - 1);
            expect(line.right).toBeLessThanOrEqual(link.right + 1);
          }
      }
    }
  }
  const plain = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 375, height: 812 },
  });
  try {
    const reader = await plain.newPage();
    await reader.goto(
      "http://127.0.0.1:13000/knowledge/catalogue-note-2?readingPath=synthetic-series"
    );
    const nav = reader.getByRole("navigation", { name: "현재 글의 읽기 경로" });
    await expect(nav).toContainText("2 / 3 단계");
    await nav.getByRole("link", { name: /^다음:/ }).press("Enter");
    await expect(reader).toHaveURL(/catalogue-note-3\?readingPath=synthetic-series$/);
    await expect(reader.getByRole("navigation", { name: "현재 글의 읽기 경로" })).toContainText(
      "3 / 3 단계"
    );
  } finally {
    await plain.close();
  }
});

test("library and article headers show real series instead of maturity or catalogue ordinals", async ({
  page,
  request,
  browser,
}) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reading-series");
  await page.goto("/library");
  await expect(page.getByRole("heading", { name: "시리즈로 읽기" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Synthetic reading series/ })).toHaveAttribute(
    "href",
    "/reading-paths/synthetic-series"
  );
  await expect(page.locator("main")).not.toContainText("Volume");
  await page.goto("/knowledge/catalogue-note-2");
  const header = page.locator("article > header");
  await expect(header.getByRole("navigation", { name: "이 글의 시리즈" })).toContainText(
    "Synthetic reading series"
  );
  await expect(header).toContainText("2 / 3편");
  await expect(header).not.toContainText("SEED shelf");
  await expect(page.getByRole("navigation", { name: "현재 글의 읽기 경로" })).toContainText(
    "이 글을 읽을 경로를 선택하세요."
  );
  await expect(page.getByRole("link", { name: /^다음:/ })).toHaveCount(0);
  const noJs = await browser.newContext({ javaScriptEnabled: false });
  try {
    const reader = await noJs.newPage();
    await reader.goto("http://127.0.0.1:13000/knowledge/catalogue-note-2");
    await expect(reader.getByRole("navigation", { name: "이 글의 시리즈" })).toContainText(
      "2 / 3편"
    );
  } finally {
    await noJs.close();
  }
});

test("owner sees membership beyond page one and partial failures never appear as no series", async ({
  browser,
}) => {
  const owner = await browser.newContext();
  await owner.addCookies([
    { name: "KNOWLEDGE_OS_SESSION", value: "e2e", url: "http://127.0.0.1:13000" },
  ]);
  const page = await owner.newPage();
  let failSecond = false;
  let duplicate = false;
  const id = "00000000-0000-0000-0000-000000000001";
  const step = {
    id,
    title: "PRIVATE-SOURCE-MARKER",
    slug: null,
    lifecycle: "DRAFT",
    visibility: "PRIVATE",
    publicEligible: false,
  };
  const path = {
    id: "00000000-0000-0000-0000-000000000099",
    title: "Owner-only series",
    introduction: "",
    audience: "",
    slug: null,
    currentRevisionNumber: 1,
    publishedRevisionNumber: null,
    published: false,
    archived: false,
    steps: [step],
    publishedSteps: [],
    publicEligible: false,
    updatedAt: "2026-10-09T00:00:00Z",
  };
  await page.route("**/api/workspace/reading-paths?**", async (route) => {
    const index = new URL(route.request().url()).searchParams.get("page");
    if (index === "1" && failSecond) return route.fulfill({ status: 503, body: "{}" });
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items:
          index === "1"
            ? [{ ...path, id: duplicate ? "unrelated-0" : path.id }]
            : Array.from({ length: 20 }, (_, i) => ({
                ...path,
                id: `unrelated-${i}`,
                steps: [],
                publishedSteps: [],
              })),
        page: Number(index),
        size: 20,
        totalElements: 21,
        totalPages: 2,
      }),
    });
  });
  try {
    await page.goto(`/workspace/documents/${id}`);
    const panel = page.getByRole("region", { name: "게시 전 분류와 시리즈 확인" });
    await expect(panel).toContainText("작업본: 1 / 1편");
    await expect(panel).toContainText("아직 게시하지 않은 시리즈");
    await page.getByLabel(/^Title/).fill("Unsaved owner manuscript");
    let guarded = false;
    page.once("dialog", async (dialog) => {
      guarded = dialog.message().includes("Discard unsaved edits");
      await dialog.dismiss();
    });
    await panel.getByRole("link", { name: "시리즈 관리", exact: true }).click();
    expect(guarded).toBe(true);
    await expect(page).toHaveURL(new RegExp(`/workspace/documents/${id}$`));
    await expect(page.getByLabel(/^Title/)).toHaveValue("Unsaved owner manuscript");
    failSecond = true;
    await panel.getByRole("button", { name: "연결 상태 다시 확인" }).click();
    await expect(panel.getByRole("alert")).toContainText("연결이 없다는 뜻은 아닙니다");
    await expect(panel).not.toContainText("등록된 시리즈가 없습니다");
    await expect(panel.getByRole("link", { name: /Owner-only series/ })).toHaveCount(0);
    failSecond = false;
    duplicate = true;
    await panel.getByRole("button", { name: "연결 상태 다시 확인" }).click();
    await expect(panel.getByRole("alert")).toContainText("연결 상태를 확인하지 못했습니다");
    await expect(panel).not.toContainText("등록된 시리즈가 없습니다");
  } finally {
    await owner.close();
  }
});
