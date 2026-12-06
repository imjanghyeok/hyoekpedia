import { expect, test } from "@playwright/test";
import { login } from "./owner-login";
import {
  diagramKinds,
  diagramPreset,
  type DiagramKind,
} from "../../src/app/workspace/visual-explanations/diagram-presets";

test("all diagram starts render through the real safe API, stages copy/edit/reorder/save and readers navigate reviewed outputs", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const scenes = (Object.keys(diagramKinds) as DiagramKind[]).map(diagramPreset);
  scenes[0].elements[1].explanation = "승인된 요소 설명 <script>실행되지 않음</script>";
  scenes[0].animations.push({
    id: "synthetic-highlight",
    targetType: "ELEMENT",
    targetId: scenes[0].elements[1].id,
    property: "HIGHLIGHT",
    motionVersion: 1,
    startMillis: 0,
    durationMillis: 4000,
  });
  const created = await page.request.post("/api/workspace/visual-projects", {
    headers,
    data: { schemaVersion: 1, scenes },
  });
  expect(created.status()).toBe(201);
  const project = await created.json();
  for (let index = 0; index < scenes.length; index++) {
    const svg = await page.request.get(
      `/api/workspace/visual-projects/${project.id}/revisions/1/scenes/${index}/export.svg`
    );
    expect(svg.status(), diagramKinds[(Object.keys(diagramKinds) as DiagramKind[])[index]]).toBe(
      200
    );
    expect(svg.headers()["cache-control"]).toContain("no-store");
    const text = await svg.text();
    expect(text).toContain("<svg");
    expect(text).not.toContain(scenes[index].id);
  }
  await page.goto(`/workspace/visual-explanations/${project.id}`);
  await page.getByText("그룹 편집", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "선택 그룹", exact: true })
    .selectOption(scenes[0].groups![0].id);
  await page.getByLabel("그룹 이름", { exact: true }).fill("서비스 영역");
  await page.getByRole("button", { name: "그룹 오른쪽 이동", exact: true }).click();
  await page.getByLabel("그룹 잠금", { exact: true }).check();
  await expect(page.getByRole("button", { name: "그룹 오른쪽 이동", exact: true })).toBeDisabled();
  await page.getByLabel("그룹 잠금", { exact: true }).uncheck();
  await page.getByLabel("그룹 전체 숨김", { exact: true }).check();
  await expect(
    page.getByRole("button", { name: `그림 요소: ${scenes[0].elements[2].content}`, exact: true })
  ).toHaveCount(0);
  await page.getByLabel("그룹 전체 숨김", { exact: true }).uncheck();
  await expect(
    page.getByRole("button", { name: `그림 요소: ${scenes[0].elements[2].content}`, exact: true })
  ).toBeVisible();
  const copy = page.getByRole("button", { name: "다음 단계로 복제", exact: true });
  await expect(copy).toBeEnabled();
  await copy.click();
  const tabs = page.getByLabel("단계와 장면", { exact: true });
  await expect(tabs.getByRole("button", { name: "장면 13", exact: true })).toBeVisible();
  await page.getByLabel("문구", { exact: true }).fill("구조도 다음 단계");
  await page.getByRole("button", { name: "앞 단계로 이동", exact: true }).click();
  await page.getByRole("button", { name: "뒤 단계로 이동", exact: true }).click();
  await page.getByRole("button", { name: "변경 저장", exact: true }).click();
  await expect(page.getByText("저장 버전 2", { exact: true })).toBeVisible();
  await page.reload();
  await expect(tabs.getByRole("button", { name: "장면 13", exact: true })).toBeVisible();
  await tabs.getByRole("button", { name: "장면 2", exact: true }).click();
  await expect(page.getByLabel("문구", { exact: true })).toHaveValue("구조도 다음 단계");

  const base = `/api/workspace/visual-projects/${project.id}/publication`;
  const reviewResponse = await page.request.post(`${base}/review`, {
    headers,
    data: {
      expectedProjectRevisionNumber: 2,
      revisionNumber: 2,
      title: "단계 도식 통합 예제",
      summary: "격리된 합성 검증 자료",
      slug: "synthetic-diagram-stages",
      visibility: "PUBLIC",
      scenes: [
        { sceneIndex: 0, caption: "첫 단계", transcript: "구조를 확인한다." },
        { sceneIndex: 1, caption: "다음 단계", transcript: "변경한 구조를 확인한다." },
      ],
    },
  });
  expect(reviewResponse.status()).toBe(200);
  const review = await reviewResponse.json();
  expect(
    (
      await page.request.post(`${base}/publish`, {
        headers,
        data: {
          reviewId: review.reviewId,
          expectedPublicationRevisionNumber: 0,
        },
      })
    ).status()
  ).toBe(200);
  const readerContext = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    viewport: { width: 375, height: 812 },
  });
  const staticContext = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    javaScriptEnabled: false,
  });
  try {
    const reader = await readerContext.newPage();
    await reader.goto("/visuals/synthetic-diagram-stages");
    await reader.getByRole("button", { name: "한 단계씩 보기", exact: true }).click();
    await expect(reader.getByRole("img", { name: "첫 단계", exact: true })).toBeVisible();
    await expect(reader.getByRole("button", { name: "이전 단계", exact: true })).toBeDisabled();
    const detail = reader.getByRole("button", {
      name: `설명: ${scenes[0].elements[1].content}`,
      exact: true,
    });
    await detail.focus();
    await reader.keyboard.press("Enter");
    await expect(reader.getByRole("status").filter({ hasText: "승인된 요소 설명" })).toContainText(
      "<script>실행되지 않음</script>"
    );
    expect(
      await reader
        .locator("script")
        .filter({ hasText: /^실행되지 않음$/ })
        .count()
    ).toBe(0);
    await reader.getByRole("button", { name: "요소 설명 닫기", exact: true }).click();
    await reader.getByRole("button", { name: "그림 확대", exact: true }).click();
    await reader.getByRole("button", { name: "그림 확대", exact: true }).click();
    await expect(reader.getByText("200%", { exact: true })).toBeVisible();
    const viewport = reader.getByRole("group", { name: "그림 이동 영역", exact: true });
    const bounds = await viewport.boundingBox();
    await reader.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + 60);
    await reader.mouse.down();
    await reader.mouse.move(bounds!.x + bounds!.width / 2 + 30, bounds!.y + 90);
    await reader.mouse.up();
    await expect(viewport.locator("div").first()).toHaveAttribute(
      "style",
      /translate\(30px, 30px\)/
    );
    expect(
      await viewport
        .locator("div")
        .first()
        .evaluate((element) => getComputedStyle(element).transform)
    ).toContain("matrix(2, 0, 0, 2,");
    const imageBounds = await reader
      .getByRole("img", { name: "첫 단계", exact: true })
      .boundingBox();
    const overlayBounds = await reader.getByTestId("motion-overlay").boundingBox();
    expect(imageBounds!.width / bounds!.width).toBeCloseTo(2, 1);
    expect(Math.abs(imageBounds!.width - overlayBounds!.width)).toBeLessThan(1);
    expect(Math.abs(imageBounds!.height - overlayBounds!.height)).toBeLessThan(1);
    await viewport.focus();
    await reader.keyboard.press("ArrowRight");
    await expect(viewport.locator("div").first()).toHaveAttribute(
      "style",
      /translate\(10px, 30px\)/
    );
    await reader.keyboard.press("Escape");
    await expect(reader.getByText("100%", { exact: true })).toBeVisible();
    await reader.getByRole("button", { name: "다음 단계", exact: true }).click();
    await expect(reader.getByRole("img", { name: "다음 단계", exact: true })).toBeVisible();
    await expect(reader.getByRole("img", { name: "첫 단계", exact: true })).toHaveCount(0);
    await reader.getByRole("button", { name: "단계 자동 넘김", exact: true }).click();
    await expect(reader.getByRole("img", { name: "첫 단계", exact: true })).toBeVisible();
    await expect(reader.getByRole("img", { name: "다음 단계", exact: true })).toBeVisible({
      timeout: 6000,
    });
    await reader.getByRole("button", { name: "단계 일시정지", exact: true }).click();
    await reader.emulateMedia({ reducedMotion: "reduce" });
    await expect(
      reader.getByRole("button", { name: "단계 자동 넘김", exact: true })
    ).toBeDisabled();
    await reader.getByRole("button", { name: "이전 단계", exact: true }).click();
    await expect(reader.getByRole("img", { name: "첫 단계", exact: true })).toBeVisible();
    await reader.getByRole("button", { name: "다음 단계", exact: true }).focus();
    await reader.keyboard.press("Enter");
    await expect(reader.getByRole("img", { name: "다음 단계", exact: true })).toBeVisible();
    expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    const staticReader = await staticContext.newPage();
    await staticReader.goto("/visuals/synthetic-diagram-stages");
    await expect(staticReader.getByRole("img", { name: "첫 단계", exact: true })).toBeVisible();
    await expect(staticReader.getByRole("img", { name: "다음 단계", exact: true })).toBeVisible();
    await expect(
      staticReader.getByRole("button", { name: "한 단계씩 보기", exact: true })
    ).toHaveCount(0);
    await expect(staticReader.getByRole("button", { name: "그림 확대", exact: true })).toHaveCount(
      0
    );
    await staticReader
      .locator("details")
      .filter({ has: staticReader.locator("summary", { hasText: "요소별 설명" }) })
      .first()
      .locator("summary")
      .click();
    await expect(
      staticReader
        .getByText("승인된 요소 설명 <script>실행되지 않음</script>", { exact: true })
        .first()
    ).toBeVisible();
    const dto = await (
      await reader.request.get("/api/public/visuals/synthetic-diagram-stages")
    ).json();
    expect(JSON.stringify(dto)).not.toContain(project.id);
    const firstImage = dto.scenes[0].imageUrl;
    expect((await reader.request.get(firstImage)).status()).toBe(200);
    expect(
      (
        await page.request.post(`${base}/unpublish`, {
          headers,
          data: { expectedPublicationRevisionNumber: 1 },
        })
      ).status()
    ).toBe(200);
    expect((await reader.request.get(firstImage)).status()).toBe(404);
    expect(
      (await reader.request.get("/api/public/visuals/synthetic-diagram-stages")).status()
    ).toBe(404);
  } finally {
    await readerContext.close();
    await staticContext.close();
  }
});
