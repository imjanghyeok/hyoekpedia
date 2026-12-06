import { expect, test } from "@playwright/test";
import { login } from "./owner-login";
import { openVisualDetails } from "./visual-authoring";

test("owner draws a new diagram directly, undoes gestures, connects and animates it without a scenario preset", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  await login(page);
  await page.goto("/workspace/visual-explanations/new");
  await expect(page.getByRole("heading", { name: "그림 만들기", exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "전송 적체 모션 예시 장면 추가" })
  ).not.toBeVisible();
  await expect(page.getByRole("button", { name: /^그림 요소:/ })).toHaveCount(0);
  await page.getByRole("button", { name: "카드 추가", exact: true }).click();
  await page.getByLabel("문구", { exact: true }).fill("클라이언트");
  await page.getByRole("button", { name: "복제", exact: true }).click();
  await page.getByRole("button", { name: "삭제", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "그림 요소: 클라이언트", exact: true })
  ).toHaveCount(1);
  await page.getByRole("button", { name: "카드 추가", exact: true }).click();
  await page.getByLabel("문구", { exact: true }).fill("서버");
  await page.getByRole("button", { name: "그림 요소: 클라이언트", exact: true }).click();
  await openVisualDetails(page);
  const originalX = Number(await page.getByLabel("x", { exact: true }).inputValue());
  const object = page.getByRole("button", { name: "그림 요소: 클라이언트", exact: true });
  await object.scrollIntoViewIfNeeded();
  const box = (await object.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 70, box.y + 20, { steps: 8 });
  await page.mouse.up();
  const movedX = Number(await page.getByLabel("x", { exact: true }).inputValue());
  expect(movedX).toBeGreaterThan(originalX);
  await page.getByRole("button", { name: "실행 취소", exact: true }).click();
  await expect(page.getByLabel("x", { exact: true })).toHaveValue(String(originalX));
  await page.getByRole("button", { name: "다시 실행", exact: true }).click();
  await expect(page.getByLabel("x", { exact: true })).toHaveValue(String(movedX));
  const oldWidth = Number(await page.getByLabel("width", { exact: true }).inputValue());
  const handle = (await page
    .getByRole("button", { name: "크기 조절", exact: true })
    .boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 + 25, handle.y + handle.height / 2 + 20, {
    steps: 4,
  });
  await page.mouse.up();
  expect(Number(await page.getByLabel("width", { exact: true }).inputValue())).toBeGreaterThan(
    oldWidth
  );
  await page.getByRole("button", { name: "연결 도구", exact: true }).click();
  await object.click();
  await page.getByRole("button", { name: "그림 요소: 서버", exact: true }).click();
  await expect(page.getByRole("button", { name: "연결선 선택", exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "연결선 선택", exact: true }).focus();
  await page.keyboard.press("Delete");
  await expect(page.getByRole("button", { name: "연결선 선택", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^그림 요소:/ })).toHaveCount(2);
  await page.getByRole("button", { name: "실행 취소", exact: true }).click();
  await expect(page.getByRole("button", { name: "연결선 선택", exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "카드 추가", exact: true }).click();
  await page.getByRole("button", { name: "연결 도구", exact: true }).click();
  await page.getByRole("button", { name: "그림 요소: 텍스트", exact: true }).click();
  await page.getByRole("button", { name: "실행 취소", exact: true }).click();
  await page.getByRole("button", { name: "그림 요소: 서버", exact: true }).click();
  await expect(page.getByRole("button", { name: "연결선 선택", exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: /^그림 요소:/ })).toHaveCount(2);
  await page.getByRole("button", { name: "그림 요소: 서버", exact: true }).dblclick();
  await page.getByLabel("그림에서 문구 편집").fill("서비스 & <script>");
  await page.getByLabel("그림에서 문구 편집").press("Enter");
  await page.getByRole("tab", { name: "모션", exact: true }).click();
  await page.getByRole("button", { name: "깜빡임 적용", exact: true }).click();
  await page.getByRole("button", { name: "연결선 선택", exact: true }).click();
  await page.getByRole("button", { name: "도착 강조 적용", exact: true }).click();
  await page.getByRole("button", { name: "재생", exact: true }).click();
  await expect(page.getByTestId("motion-packet")).toBeVisible();
  await page.getByRole("button", { name: "일시정지", exact: true }).click();
  await page.getByRole("tab", { name: "그래프", exact: true }).click();
  await page.getByRole("button", { name: "수치 변화 추가", exact: true }).click();
  await page.getByLabel("처음 값", { exact: true }).fill("10");
  await page.getByLabel("마지막 값", { exact: true }).fill("80");
  await page.getByText("그래프 세부 설정", { exact: true }).click();
  const counter = page.getByRole("button", { name: "그래픽: 수치 변화", exact: true });
  await counter.scrollIntoViewIfNeeded();
  await counter.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByLabel("왼쪽", { exact: true })).toHaveValue("81");
  const counterBox = (await counter.boundingBox())!;
  await page.mouse.move(counterBox.x + counterBox.width / 2, counterBox.y + counterBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    counterBox.x + counterBox.width / 2 + 15,
    counterBox.y + counterBox.height / 2 + 15,
    { steps: 3 }
  );
  await page.mouse.up();
  const graphicX = Number(await page.getByLabel("왼쪽", { exact: true }).inputValue());
  expect(graphicX).toBeGreaterThan(81);
  const graphHandle = (await page
    .getByRole("button", { name: "그래픽 크기 조절", exact: true })
    .boundingBox())!;
  await page.mouse.move(
    graphHandle.x + graphHandle.width / 2,
    graphHandle.y + graphHandle.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    graphHandle.x + graphHandle.width / 2 + 10,
    graphHandle.y + graphHandle.height / 2 + 10,
    { steps: 3 }
  );
  await page.mouse.up();
  const graphicWidth = Number(await page.getByLabel("너비", { exact: true }).inputValue());
  expect(graphicWidth).toBeGreaterThan(920);
  await page.getByRole("button", { name: "그림 저장", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/visual-explanations\/[a-f0-9-]+$/);
  const id = page.url().split("/").at(-1)!;
  await page.reload();
  const saved = await (await page.request.get(`/api/workspace/visual-projects/${id}`)).json();
  expect(saved.visibility).toBe("PRIVATE");
  expect(saved.scenes).toHaveLength(1);
  expect(saved.scenes[0].elements.map((element: { content: string }) => element.content)).toEqual([
    "클라이언트",
    "서비스 & <script>",
  ]);
  expect(saved.scenes[0].elements[0].x).toBe(movedX);
  expect(saved.scenes[0].elements[0].width).toBeGreaterThan(oldWidth);
  expect(saved.scenes[0].connections).toHaveLength(1);
  expect(saved.scenes[0].animations).toHaveLength(3);
  expect(saved.scenes[0].animations.map((cue: { startMillis: number }) => cue.startMillis)).toEqual(
    [0, 3000, 4000]
  );
  expect(saved.scenes[0].animations[0].repeatCount).toBe(3);
  expect(
    saved.scenes[0].graphics[0].keyframes.map((frame: { value: number }) => frame.value)
  ).toEqual([10, 80]);
  expect(saved.scenes[0].graphics[0]).toMatchObject({ x: graphicX, width: graphicWidth });
  expect(saved.scenes[0].animations[0].targetId).toBe(saved.scenes[0].elements[1].id);
  const anonymous = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  expect((await anonymous.request.get(`/api/workspace/visual-projects/${id}`)).status()).toBe(401);
  const svg = await page.request.get(
    `/api/workspace/visual-projects/${id}/revisions/1/scenes/0/export.svg`
  );
  expect(svg.status()).toBe(200);
  const svgText = await svg.text();
  expect(svgText).toContain("&amp;");
  expect(svgText).toContain("&lt;script&gt;");
  expect(svgText).not.toContain("<script>");
  await anonymous.close();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("toolbar", { name: "그림 도구" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
});
