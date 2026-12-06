import { openVisualDetails } from "./visual-authoring";
import { expandWritingSettings } from "./owner-login";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

test("owner authors flow timing, saves, reviews, publishes and readers control safe motion with static fallback", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  await login(page);
  await page.goto("/workspace/visual-explanations/new");
  await openVisualDetails(page);
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "쿠키·세션 예제 장면 추가" }).click();
  await openVisualDetails(page);
  await page.getByRole("tab", { name: "모션", exact: true }).click();
  await expandWritingSettings(page);
  await page.getByText("전체 연결과 개별 모션 추가", { exact: true }).click();
  await page.getByRole("button", { name: "연결 순서로 모션 추가" }).click();
  const inspector = page.getByRole("region", { name: "흐름 애니메이션 편집" });
  await inspector.locator("summary").filter({ hasText: "모션 1 ·" }).click();
  await inspector.getByLabel("시작 시간 (ms)", { exact: true }).first().fill("200");
  await inspector.getByLabel("이동·강조 시간 (ms)", { exact: true }).first().fill("800");
  await inspector.getByLabel("모션 색상").first().selectOption("GOLD");
  await inspector.getByLabel("빛 크기").first().fill("18");
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "재생", exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByTestId("motion-packet")).toBeVisible();
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "일시정지", exact: true }).click();
  const paused = await page.getByLabel("흐름 시간", { exact: true }).inputValue();
  await page.waitForTimeout(150);
  expect(await page.getByLabel("흐름 시간", { exact: true }).inputValue()).toBe(paused);
  await expandWritingSettings(page);
  await page.getByLabel("흐름 시간", { exact: true }).fill("0");
  await expandWritingSettings(page);
  await expect(page.getByLabel("흐름 시간", { exact: true })).toHaveValue("0");
  const browserNode = page.getByRole("button", { name: "그림 요소: 브라우저", exact: true });
  await browserNode.scrollIntoViewIfNeeded();
  const bounds = (await browserNode.boundingBox())!;
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + 25, bounds.y + bounds.height / 2, {
    steps: 3,
  });
  await page.mouse.up();
  await openVisualDetails(page);
  expect(Number(await page.getByLabel("x", { exact: true }).inputValue())).toBeGreaterThan(80);
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "그림 저장", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/visual-explanations\/[0-9a-f-]+$/);
  await openVisualDetails(page);
  const id = page.url().split("/").at(-1)!;
  await page.reload();
  await openVisualDetails(page);
  await page.getByRole("tab", { name: "모션", exact: true }).click();
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "장면 2", exact: true }).click();
  await openVisualDetails(page);
  await page.getByRole("tab", { name: "모션", exact: true }).click();
  await inspector.locator("summary").filter({ hasText: "모션 1 ·" }).click();
  await expect(inspector.getByLabel("빛 크기").first()).toHaveValue("18");
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const base = `/api/workspace/visual-projects/${id}/publication`;
  const panel = page.getByRole("region", { name: "시각화 검토와 공개", exact: true });
  await panel.getByLabel("공개 시각화 제목").fill("Synthetic flow");
  await panel.getByLabel("그림 전체 요약").fill("Cookie identifier travels to the server");
  await panel.getByLabel("시각화 공개 주소").fill("synthetic-flow-motion");
  await panel.getByRole("combobox", { name: "공개 장면 1", exact: true }).selectOption("1");
  await panel.getByLabel("장면 1 캡션", { exact: true }).fill("Cookie and server state");
  await panel
    .getByLabel("장면 1 텍스트 설명", { exact: true })
    .fill(
      "The browser sends an identifier. The server checks server-side state. The motion sequence is an editable illustration."
    );
  const reviewResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith(`${base}/review`) && response.request().method() === "POST"
  );
  await panel.getByRole("button", { name: "저장본으로 공개 검토본 만들기" }).click();
  const review = await (await reviewResponse).json();
  expect(review.scenes[0].motion.cues[0]).toMatchObject({
    startMillis: 200,
    durationMillis: 800,
    color: "GOLD",
    size: 18,
  });
  const preview = panel.getByRole("region", { name: "발행 전 검토본" });
  await expect(preview.getByRole("checkbox")).toBeEnabled();
  await preview.getByRole("button", { name: "재생", exact: true }).click();
  await expect(preview.getByTestId("motion-packet")).toBeVisible();
  await preview.getByRole("button", { name: "일시정지", exact: true }).click();
  await preview.getByRole("checkbox").check();
  await preview.getByRole("button", { name: "검토한 시각화 발행" }).click();
  await expect(panel.getByText("검토한 snapshot을 명시적으로 발행했습니다.")).toBeVisible();
  const anonymous = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  try {
    const reader = await anonymous.newPage();
    await reader.goto("/visuals/synthetic-flow-motion");
    await expect(reader.getByRole("button", { name: "재생", exact: true })).toBeVisible();
    expect(await reader.getByTestId("motion-packet").count()).toBe(0); // Never auto-play
    await reader.getByLabel("흐름 시간", { exact: true }).fill("600");
    await expect(reader.getByTestId("motion-packet")).toHaveAttribute("transform", /translate\(/);
    const at600 = await reader.getByTestId("motion-packet").getAttribute("transform");
    await reader.getByLabel("흐름 시간", { exact: true }).fill("800");
    expect(await reader.getByTestId("motion-packet").getAttribute("transform")).not.toBe(at600);
    await reader.getByLabel("흐름 시간", { exact: true }).fill("1300");
    await expect(reader.getByTestId("motion-highlight")).toBeVisible();
    await reader.screenshot({ path: "/tmp/kos52-flow-highlight.png", fullPage: true });
    const json = await (
      await anonymous.request.get("/api/public/visuals/synthetic-flow-motion")
    ).json();
    expect(JSON.stringify(json)).not.toContain(id);
    expect(JSON.stringify(json)).not.toContain("cookies-1");
    expect(JSON.stringify(json)).not.toContain("targetId");
    const svg = await (await anonymous.request.get(json.scenes[0].imageUrl)).text();
    expect(svg).not.toContain("<animate");
    await reader.emulateMedia({ reducedMotion: "reduce" });
    await expect(
      reader.getByText("모션 감소 설정에 따라 정적 그림과 아래 설명을 표시합니다.")
    ).toBeVisible();
    await expect(reader.getByTestId("motion-overlay")).toHaveCount(0);
    await expect(reader.getByRole("img")).toBeVisible();
    await reader.emulateMedia({ reducedMotion: "no-preference" });
    await reader.setViewportSize({ width: 1440, height: 1000 });
    expect((await reader.getByRole("img").boundingBox())!.width).toBeCloseTo(
      (await reader.getByTestId("motion-overlay").boundingBox())!.width,
      0
    );
    await reader.setViewportSize({ width: 375, height: 812 });
    expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    const stage = reader.getByRole("img");
    expect((await stage.boundingBox())!.width).toBeCloseTo(
      (await reader.getByTestId("motion-overlay").boundingBox())!.width,
      0
    );
    // A published Knowledge document uses the same player and immutable safe projection.
    const document = await (
      await page.request.post("/api/workspace/documents", {
        headers,
        data: {
          type: "KNOWLEDGE",
          title: "Flow knowledge",
          contentMarkdown: `Before figure.\n\n[이 그림의 흐름 재생 보기](/visuals/synthetic-flow-motion)\n\nAfter figure.`,
          knowledgeMaturity: "SEED",
        },
      })
    ).json();
    const state = await (await page.request.get(base)).json();
    expect(
      (
        await page.request.put(`/api/workspace/documents/${document.id}/visuals`, {
          headers,
          data: { expectedRevisionNumber: 1, snapshotIds: [state.currentSnapshot.snapshotId] },
        })
      ).status()
    ).toBe(200);
    expect(
      (
        await page.request.post(`/api/workspace/documents/${document.id}/review`, {
          headers,
          data: { expectedRevisionNumber: 2 },
        })
      ).status()
    ).toBe(200);
    expect(
      (
        await page.request.post(`/api/workspace/documents/${document.id}/publish`, {
          headers,
          data: {
            expectedRevisionNumber: 3,
            slug: "synthetic-flow-knowledge",
            visibility: "PUBLIC",
          },
        })
      ).status()
    ).toBe(200);
    await reader.goto("/knowledge/synthetic-flow-knowledge");
    await expect(reader.locator("[data-inline-visual]")).toHaveCount(1);
    const inlineViewport = reader.locator("[data-inline-visual] img").locator("..").locator("..");
    const viewportBounds = await inlineViewport.boundingBox();
    const linked = await (
      await anonymous.request.get("/api/public/documents/synthetic-flow-knowledge/visuals")
    ).json();
    expect(viewportBounds).not.toBeNull();
    expect(
      Math.abs(
        viewportBounds!.height / viewportBounds!.width - linked[0].scenes[0].contentHeight / 1080
      ),
      JSON.stringify({
        viewportBounds,
        height: linked[0].scenes[0].contentHeight,
        css: await inlineViewport.evaluate((e) => ({
          aspect: getComputedStyle(e).aspectRatio,
          html: e.outerHTML.slice(0, 400),
        })),
      })
    ).toBeLessThan(0.02);
    await expect(reader.getByRole("button", { name: "재생", exact: true })).toBeVisible();
    await reader.getByRole("button", { name: "재생", exact: true }).focus();
    await reader.keyboard.press("Enter");
    await expect(reader.getByRole("button", { name: "일시정지", exact: true })).toBeVisible();
    await reader.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(reader.getByRole("button", { name: "재생", exact: true })).toBeVisible();
    // The diagram complements desktop prose and remains full-width on narrow screens.
    await reader.setViewportSize({ width: 1440, height: 1000 });
    const figureWidth = (await inlineViewport.boundingBox())!.width;
    const articleWidth = (await reader.locator("article").boundingBox())!.width;
    expect(figureWidth).toBeCloseTo(512, 0);
    const figureBox = (await inlineViewport.boundingBox())!;
    const articleBox = (await reader.locator("article").boundingBox())!;
    expect(figureBox.x + figureBox.width / 2).toBeCloseTo(articleBox.x + articleBox.width / 2, 0);
    expect(figureWidth).toBeLessThan(articleWidth * 0.9);
    // Bringing a tall source image into view must not scroll inside its cropped viewport.
    await reader.locator("[data-inline-visual] img").click();
    const crop = await inlineViewport.evaluate((e) => {
      const image = e.querySelector("img")!;
      return { top: e.getBoundingClientRect().top, imageTop: image.getBoundingClientRect().top };
    });
    expect(crop.imageTop).toBeCloseTo(crop.top, 0);
    expect(
      await reader
        .locator("[data-rendering-policy] p")
        .first()
        .evaluate((e) => getComputedStyle(e).fontSize)
    ).toBe("17px");
    await reader.setViewportSize({ width: 390, height: 844 });
    await reader.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    await expect(reader.getByRole("button", { name: "재생", exact: true })).toBeVisible();
    await reader.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
    const staticContext = await browser.newContext({
      baseURL: process.env.REAL_E2E_WEB_URL,
      javaScriptEnabled: false,
    });
    try {
      const staticReader = await staticContext.newPage();
      await staticReader.goto("/knowledge/synthetic-flow-knowledge");
      await expect(staticReader.getByRole("img")).toBeVisible();
      await staticReader.getByText("글로 읽기", { exact: true }).click();
      await expect(staticReader.getByText(/The browser sends an identifier/)).toBeVisible();
      await expect(staticReader.getByRole("button", { name: "재생", exact: true })).toHaveCount(0);
    } finally {
      await staticContext.close();
    }
    expect(
      (
        await page.request.post(`${base}/unpublish`, {
          headers,
          data: { expectedPublicationRevisionNumber: 1 },
        })
      ).status()
    ).toBe(200);
    await reader.reload();
    await expect(reader.getByRole("button", { name: "재생", exact: true })).toHaveCount(0);
    expect((await anonymous.request.get(json.scenes[0].imageUrl)).status()).toBe(404);
  } finally {
    await anonymous.close();
  }
});
