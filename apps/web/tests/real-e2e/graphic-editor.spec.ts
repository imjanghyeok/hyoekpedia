import { openVisualDetails } from "./visual-authoring";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

test("owner edits timed queue graphics, reloads and publishes the same values with private and static safeguards", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  await login(page);
  await page.goto("/workspace/visual-explanations/new");
  await openVisualDetails(page);
  await page.getByRole("button", { name: "전송 적체 모션 예시 장면 추가" }).click();
  await page.getByRole("tab", { name: "그래프", exact: true }).click();
  const inspector = page.getByRole("region", { name: "설명용 모션 그래픽 편집", exact: true });
  await inspector.getByLabel("그래픽 이름", { exact: true }).first().fill("전송 대기 예시");
  await page.getByRole("button", { name: "그림 저장", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/visual-explanations\/[0-9a-f-]+$/);
  await openVisualDetails(page);
  const id = page.url().split("/").at(-1)!;
  await page.reload();
  await openVisualDetails(page);
  await page.getByRole("tab", { name: "그래프", exact: true }).click();
  await page.getByRole("button", { name: "장면 2", exact: true }).click();
  await openVisualDetails(page);
  await page.getByRole("tab", { name: "그래프", exact: true }).click();
  await expect(inspector.getByLabel("그래픽 이름", { exact: true }).first()).toHaveValue(
    "전송 대기 예시"
  );
  await page.getByLabel("흐름 시간", { exact: true }).fill("25000");
  await expect(page.locator('[data-testid="motion-overlay"] [data-kind="QUEUE"]')).toContainText(
    "200 개"
  );
  await page.getByRole("button", { name: "재생", exact: true }).click();
  await expect(page.getByTestId("motion-packet")).toBeVisible(); // recovery keeps transmitting
  await page.getByRole("button", { name: "일시정지", exact: true }).click();
  const paused = await page.getByLabel("흐름 시간", { exact: true }).inputValue();
  await page.waitForTimeout(150);
  expect(await page.getByLabel("흐름 시간", { exact: true }).inputValue()).toBe(paused);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const panel = page.getByRole("region", { name: "시각화 검토와 공개", exact: true });
  await panel.getByLabel("공개 시각화 제목").fill("메시지가 쌓이는 예시");
  await panel
    .getByLabel("그림 전체 요약")
    .fill("설명용 가정: 생산과 전송 속도의 차이가 대기량으로 남습니다.");
  await panel.getByLabel("시각화 공개 주소").fill("synthetic-queue-graphics");
  await panel.getByRole("combobox", { name: "공개 장면 1", exact: true }).selectOption("1");
  await panel
    .getByLabel("장면 1 캡션", { exact: true })
    .fill("정적 그림은 5초 시점, 재생하면 45초까지 확인합니다.");
  await panel
    .getByLabel("장면 1 텍스트 설명", { exact: true })
    .fill(
      "같은 크기의 메시지를 생산100 전송20개/초로5초간 보내면400개가 쌓입니다. 이후 생산10 전송20이면40초뒤 비워집니다. 실측이 아닙니다."
    );
  await panel.getByRole("button", { name: "저장본으로 공개 검토본 만들기" }).click();
  const preview = panel.getByRole("region", { name: "발행 전 검토본" });
  await preview.getByLabel("흐름 시간", { exact: true }).fill("25000");
  await expect(preview.locator('[data-kind="QUEUE"]')).toContainText("200 개");
  await preview.getByRole("checkbox").check();
  await preview.getByRole("button", { name: "검토한 시각화 발행" }).click();
  await expect(panel.getByText("검토한 snapshot을 명시적으로 발행했습니다.")).toBeVisible();
  const context = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  const plain = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    javaScriptEnabled: false,
  });
  try {
    const reader = await context.newPage();
    await reader.goto("/visuals/synthetic-queue-graphics");
    await expect(reader.getByLabel("흐름 시간", { exact: true })).toHaveValue("5000");
    await expect(reader.locator('[data-kind="QUEUE"]')).toContainText("400 개");
    await reader.getByRole("button", { name: "재생", exact: true }).click();
    await expect
      .poll(async () => Number(await reader.getByLabel("흐름 시간", { exact: true }).inputValue()))
      .toBeLessThan(5000);
    await reader.getByRole("button", { name: "일시정지", exact: true }).click();
    await reader.getByLabel("흐름 시간", { exact: true }).fill("25000");
    await expect(reader.locator('[data-kind="QUEUE"]')).toContainText("200 개");
    await reader.getByLabel("흐름 시간", { exact: true }).fill("45000");
    await expect(reader.locator('[data-kind="QUEUE"]')).toContainText("0 개");
    await expect(reader.locator('[data-kind="STATE"]')).toContainText("40초");
    await reader.getByLabel("흐름 시간", { exact: true }).fill("0");
    await expect(reader.getByLabel("흐름 시간", { exact: true })).toHaveValue("0");
    const publicResponse = await context.request.get(
      "/api/public/visuals/synthetic-queue-graphics"
    );
    const publicData = await publicResponse.json();
    expect(publicData.scenes[0].motion.graphics).toHaveLength(4);
    expect(publicData.scenes[0].motion.referenceMillis).toBe(5000);
    expect(JSON.stringify(publicData)).not.toContain(id);
    expect(JSON.stringify(publicData)).not.toContain("backlog-example-1");
    const svg = await (await context.request.get(publicData.scenes[0].imageUrl)).text();
    expect(svg).toContain("5s · 400");
    const noJs = await plain.newPage();
    await noJs.goto("/visuals/synthetic-queue-graphics");
    await expect(noJs.getByRole("img")).toBeVisible();
    await expect(noJs.getByRole("img")).toHaveAttribute(
      "alt",
      "정적 그림은 5초 시점, 재생하면 45초까지 확인합니다."
    );
    await reader.emulateMedia({ reducedMotion: "reduce" });
    await expect(reader.getByTestId("motion-overlay")).toHaveCount(0);
    await expect(reader.getByRole("img")).toBeVisible();
    await reader.emulateMedia({ reducedMotion: "no-preference" });
    await reader.setViewportSize({ width: 390, height: 844 });
    expect(await reader.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false
    );
    await reader.getByLabel("흐름 시간", { exact: true }).fill("5000");
    await reader.screenshot({ path: "/tmp/semantic-graphics-mobile.png", fullPage: true });
    const state = await (
      await page.request.get(`/api/workspace/visual-projects/${id}/publication`)
    ).json();
    expect(
      (
        await page.request.post(`/api/workspace/visual-projects/${id}/publication/unpublish`, {
          headers,
          data: { expectedPublicationRevisionNumber: state.publicationRevisionNumber },
        })
      ).status()
    ).toBe(200);
    expect((await context.request.get(publicData.scenes[0].imageUrl)).status()).toBe(404);
    expect(
      (await context.request.get("/api/public/visuals/synthetic-queue-graphics")).status()
    ).toBe(404);
  } finally {
    await context.close();
    await plain.close();
  }
});
