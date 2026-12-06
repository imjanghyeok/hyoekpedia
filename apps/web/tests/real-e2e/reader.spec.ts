import { expandWritingSettings } from "./owner-login";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

test("real renderer preserves no-JS reading and enhances headings, code and wide tables", async ({
  page,
  browser,
}) => {
  await login(page);
  const api = page.context().request;
  const owner = await (await api.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const code = "const value = '<safe>'; " + "x".repeat(180);
  const markdown = `# First heading\n\n### Nested heading\n\n\`\`\`js\n${code}\n\`\`\`\n\n| 원본 외부 변경 | 저장 방식 | 충돌 처리 |\n| --- | --- | --- |\n| 변경 이력을 확인합니다 | 새 버전으로 저장합니다 | 기존 원고를 유지합니다 |\n\n<script>alert('unsafe')</script>`;
  const created = await api.post("/api/workspace/documents", {
    headers,
    data: {
      type: "KNOWLEDGE",
      title: "Reader integration",
      summary: "Preserved discovery summary",
      contentMarkdown: markdown,
      knowledgeMaturity: "SEED",
    },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  expect(
    (
      await api.post(`/api/workspace/documents/${id}/review`, {
        headers,
        data: { expectedRevisionNumber: 1 },
      })
    ).status()
  ).toBe(200);
  expect(
    (
      await api.post(`/api/workspace/documents/${id}/publish`, {
        headers,
        data: {
          expectedRevisionNumber: 2,
          slug: "reader-tools-integration",
          visibility: "PUBLIC",
        },
      })
    ).status()
  ).toBe(200);
  const published = await (await api.get("/api/public/documents/reader-tools-integration")).json();
  expect(published.summary).toBe("Preserved discovery summary");
  expect(published.renderingPolicyVersion).toBe("commonmark-blog-v3");
  expect(published.renderedHtml).toContain('<h1 id="section-1">');
  expect(published.renderedHtml).toContain("<table>");
  const noJs = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    javaScriptEnabled: false,
  });
  try {
    const plain = await noJs.newPage();
    await plain.goto("/knowledge/reader-tools-integration");
    await expect(plain.locator("article > header")).not.toContainText(
      "Preserved discovery summary"
    );
    await expect(plain.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "Preserved discovery summary"
    );
    await expect(plain.locator("#section-1")).toHaveText("First heading");
    await expect(plain.locator("pre code")).toContainText(code);
    await expect(plain.locator("table")).toBeVisible();
    for (const width of [360, 390]) {
      await plain.setViewportSize({ width, height: 844 });
      expect(await plain.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true
      );
      expect(await plain.locator("table").evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
        true
      );
      expect(
        await plain
          .locator("td")
          .first()
          .evaluate((el) => el.getBoundingClientRect().width)
      ).toBeGreaterThanOrEqual(192);
    }
    expect(
      await plain.locator("main[aria-label='Knowledge article']").evaluate(async (element) => {
        const faces = await document.fonts.load(
          '18px "Pretendard Reading"',
          "상태 검사 Health check"
        );
        return (
          faces.length > 0 &&
          faces.every((face) => face.status === "loaded") &&
          getComputedStyle(element).fontFamily.includes("Pretendard Reading")
        );
      })
    ).toBe(true);
    await expect(plain.locator("article script")).toHaveCount(0);
    await expect(plain.getByRole("button", { name: "코드 1 복사" })).toHaveCount(0);
  } finally {
    await noJs.close();
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/knowledge/reader-tools-integration");
  expect(
    await page
      .locator("main[aria-label='Knowledge article']")
      .evaluate((element) => getComputedStyle(element).fontFamily.includes("Pretendard Reading"))
  ).toBe(true);
  expect(
    await page.locator("pre code").evaluate((element) => getComputedStyle(element).fontFamily)
  ).toContain("monospace");
  await expandWritingSettings(page);
  await expect(page.getByRole("link", { name: /목차로 돌아가기/ })).toHaveCount(0);
  await page.locator("#article-contents").press("Enter");
  const tocLink = page
    .getByRole("navigation", { name: "글 목차" })
    .getByRole("link", { name: "Nested heading" });
  await tocLink.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#section-2$/);
  await expect(page.locator("#section-2")).toBeFocused();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const copy = page.getByRole("button", { name: "코드 1 복사" });
  await copy.focus();
  await page.keyboard.press("Enter");
  await expandWritingSettings(page);
  await expect(page.getByRole("status")).toHaveText("코드 1을 복사했습니다.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code + "\n");
  await page.evaluate(() =>
    Object.defineProperty(navigator.clipboard, "writeText", {
      configurable: true,
      value: () => Promise.reject(new Error("Synthetic clipboard denial")),
    })
  );
  await copy.click();
  await expandWritingSettings(page);
  await expect(page.getByRole("status")).toContainText("코드를 선택해 직접 복사");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.locator("[data-reader-table-hint]")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    const metrics = await page.locator("article").evaluate((article) => {
      const header = article.querySelector("header")!;
      const body = article.querySelector("[data-rendering-policy]")!;
      return {
        headerTop: getComputedStyle(header).paddingTop,
        headerBottom: getComputedStyle(header).paddingBottom,
        bodyTop: getComputedStyle(body).paddingTop,
        fontSize: getComputedStyle(body).fontSize,
      };
    });
    expect(metrics).toEqual({
      headerTop: "24px",
      headerBottom: "24px",
      bodyTop: "24px",
      fontSize: "17px",
    });
    const table = page.locator("table");
    await table.focus();
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => table.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    await expect(table).toHaveAttribute("aria-describedby", /table-0$/);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.locator("[data-reader-table-hint]")).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  for (const selector of ["pre", "table"]) {
    const block = page.locator(selector);
    expect(await block.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
    await expect(block).toHaveAttribute("tabindex", "0");
  }
});
