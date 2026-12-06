import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";
import { effectStarter } from "../../src/components/visual-motion/effect-types";
test("approved scroll narratives keep the diagram sticky and match stage, time and accessible fallbacks", async ({
  page,
  browser,
}) => {
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json(),
    headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const scenes = [0, 1, 2].map((i) => ({
    id: "PRIVATE_STORY_" + i,
    width: 1080,
    height: 1920,
    durationMillis: 8000,
    elements: [],
    connections: [],
    animations: [],
    playbackDrive: "SCROLL",
    effects: [
      {
        ...effectStarter("PATH_DRAW", "PRIVATE_PATH_" + i),
        title: ["입력 확인", "서비스 처리", "응답 전달"][i],
      },
    ],
  }));
  const created = await page.request.post("/api/workspace/visual-projects", {
    headers,
    data: { schemaVersion: 1, scenes },
  });
  expect(created.status()).toBe(201);
  const id = (await created.json()).id,
    base = "/api/workspace/visual-projects/" + id + "/publication";
  const captions = ["첫 번째 설명", "두 번째 설명", "세 번째 설명"];
  const review = await page.request.post(base + "/review", {
    headers,
    data: {
      expectedProjectRevisionNumber: 1,
      revisionNumber: 1,
      title: "합성 스크롤 설명",
      summary: "Reviewed narrative stages",
      slug: "synthetic-scroll-story",
      visibility: "PUBLIC",
      scenes: captions.map((caption, sceneIndex) => ({
        sceneIndex,
        caption,
        transcript:
          "설명을 읽는 동안 관련된 그림의 단계가 바뀝니다.\n검토한 " + caption + "의 내용입니다.",
      })),
    },
  });
  expect(review.status()).toBe(200);
  const published = await page.request.post(base + "/publish", {
    headers,
    data: { reviewId: (await review.json()).reviewId, expectedPublicationRevisionNumber: 0 },
  });
  expect(published.status()).toBe(200);
  const context = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    viewport: { width: 1280, height: 900 },
  });
  try {
    const reader = await context.newPage();
    await reader.goto("/visuals/synthetic-scroll-story");
    const story = reader.getByRole("region", { name: "스크롤 설명", exact: true });
    await expect(story).toBeVisible();
    await reader
      .locator('[data-story-step="1"]')
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    await expect(story).toHaveAttribute("data-active-stage", "1");
    await expect(story.getByTestId("effect-frame")).toHaveCount(1);
    // Native scrolling rounds to physical pixels; verify half-time within a 1% tolerance.
    await expect
      .poll(async () =>
        Number(await story.getByTestId("effect-frame").getAttribute("data-effect-progress"))
      )
      .toBeCloseTo(0.5, 2);
    const sticky = story.locator('[aria-live="polite"]').first().locator("..");
    expect(await sticky.evaluate((el) => getComputedStyle(el).position)).toBe("sticky");
    const y = (await sticky.boundingBox())!.y;
    expect(y).toBeGreaterThanOrEqual(79);
    expect(y).toBeLessThan(82);
    await reader.evaluate(() => window.scrollBy(0, 80));
    await expect.poll(async () => Math.abs((await sticky.boundingBox())!.y - y)).toBeLessThan(3);
    await story.getByLabel("흐름 시간", { exact: true }).fill("1234");
    await reader.mouse.wheel(0, 30);
    await expect(story.getByLabel("흐름 시간", { exact: true })).toHaveValue("1234");
    await reader.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(story).toHaveAttribute("data-active-stage", "2");
    await expect
      .poll(async () =>
        Number(await story.getByTestId("effect-frame").getAttribute("data-effect-progress"))
      )
      .toBe(1);
    await reader.evaluate(() => window.scrollTo(0, 0));
    await expect(story).toHaveAttribute("data-active-stage", "0");
    await expect
      .poll(async () =>
        Number(await story.getByTestId("effect-frame").getAttribute("data-effect-progress"))
      )
      .toBe(0);
    await reader
      .locator('[data-story-step="1"]')
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    await expect(story).toHaveAttribute("data-active-stage", "1");
    await expect
      .poll(async () =>
        Number(await story.getByTestId("effect-frame").getAttribute("data-effect-progress"))
      )
      .toBeCloseTo(0.5, 2);
    await expect(story.locator("[aria-live=polite]").first()).toBeInViewport();
    expect((await sticky.boundingBox())!.y).toBeGreaterThanOrEqual(79);
    await mkdir("test-results", { recursive: true });
    await reader.screenshot({ path: "test-results/scroll-story.png", fullPage: false });
    await reader.getByRole("button", { name: "전체 그림 보기", exact: true }).click();
    await expect(story).toHaveCount(0);
    await expect(reader.getByTestId("effect-frame")).toHaveCount(3);
    await reader.getByRole("button", { name: "스크롤 설명으로 보기", exact: true }).click();
    await expect(story).toBeVisible();
    await reader.emulateMedia({ reducedMotion: "reduce" });
    await expect(story).toHaveCount(0);
    await expect(reader.getByTestId("effect-frame")).toHaveCount(3);
    await reader.emulateMedia({ reducedMotion: "no-preference" });
    await reader.setViewportSize({ width: 375, height: 812 });
    await expect(story).toHaveCount(0);
    expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    const noJs = await browser.newContext({
      baseURL: process.env.REAL_E2E_WEB_URL,
      javaScriptEnabled: false,
    });
    try {
      const plain = await noJs.newPage();
      await plain.goto("/visuals/synthetic-scroll-story");
      await expect(plain.locator("main img")).toHaveCount(3);
      await expect(plain.getByRole("region", { name: "스크롤 설명", exact: true })).toHaveCount(0);
      for (const text of captions) await expect(plain.locator("main")).toContainText(text);
    } finally {
      await noJs.close();
    }
    const noObserver = await browser.newContext({
      baseURL: process.env.REAL_E2E_WEB_URL,
      viewport: { width: 1280, height: 900 },
    });
    try {
      await noObserver.addInitScript(() => Reflect.deleteProperty(globalThis, "ResizeObserver"));
      const fallback = await noObserver.newPage(),
        errors: string[] = [];
      fallback.on("pageerror", (e) => errors.push(e.message));
      await fallback.goto("/visuals/synthetic-scroll-story");
      await expect(fallback.getByTestId("effect-frame")).toHaveCount(3);
      await expect(fallback.getByRole("region", { name: "스크롤 설명", exact: true })).toHaveCount(
        0
      );
      for (const caption of captions) await expect(fallback.locator("main")).toContainText(caption);
      expect(errors).toEqual([]);
    } finally {
      await noObserver.close();
    }
    expect(
      (
        await page.request.post(base + "/unpublish", {
          headers,
          data: { expectedPublicationRevisionNumber: 1 },
        })
      ).status()
    ).toBe(200);
    expect((await reader.request.get("/api/public/visuals/synthetic-scroll-story")).status()).toBe(
      404
    );
  } finally {
    await context.close();
  }
});
