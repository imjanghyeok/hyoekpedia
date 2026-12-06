import { expect, test } from "@playwright/test";
import { expandWritingSettings, login } from "./owner-login";

test("writer previews unsaved Markdown, publishes a draft and saves a public edit", async ({
  page,
  browser,
}) => {
  await login(page);
  await page.goto("/workspace/write");
  await page.setViewportSize({ width: 390, height: 900 });
  await page.getByLabel(/^제목/).fill("새 발행 흐름 검증용 글");
  await page.getByLabel(/^본문/).fill("## 직접 작성한 내용\n\n아직 공개하지 않은 원고입니다.");
  await page.getByRole("button", { name: "시각화 삽입", exact: true }).click();
  await expect(page.getByRole("region", { name: "Document visuals", exact: true })).toBeVisible();
  await expect(page.getByLabel(/^본문/)).toHaveValue(
    "## 직접 작성한 내용\n\n아직 공개하지 않은 원고입니다."
  );
  await expect(page.getByRole("link", { name: "새 시각화 만들기 ↗", exact: true })).toHaveAttribute(
    "target",
    "_blank"
  );
  let creates = 0;
  let publishes = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/api/workspace/documents"
    )
      creates++;
    if (request.method() === "POST" && request.url().endsWith("/publish")) publishes++;
  });
  await page.getByRole("button", { name: "미리보기", exact: true }).click();
  await expect(page.getByRole("region", { name: "작성 미리보기" })).toContainText(
    "직접 작성한 내용"
  );
  expect(creates).toBe(0);
  expect(publishes).toBe(0);
  await page.getByRole("button", { name: "작성", exact: true }).click();
  await page.getByRole("button", { name: "임시저장", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/write\/[a-f0-9-]+$/);
  await expandWritingSettings(page);
  await page.getByLabel("글 주소", { exact: true }).fill("mobile-publication-qa");
  expect(creates).toBe(1);
  expect(publishes).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
  const slug = await page.getByLabel("글 주소", { exact: true }).inputValue();
  const reader = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  expect((await reader.request.get(`/api/public/documents/${slug}`)).status()).toBe(404);
  await page.getByRole("button", { name: "발행", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/write\/[a-f0-9-]+$/);
  await expect(page.getByRole("link", { name: "공개 글 보기" })).toBeVisible();
  expect(publishes).toBe(1);
  const publicResult = await reader.request.get(`/api/public/documents/${slug}`);
  expect(publicResult.status()).toBe(200);
  expect((await publicResult.json()).renderedHtml).toContain("직접 작성한 내용");
  await page.getByLabel(/^본문/).fill("## 업데이트할 새 내용");
  await page.getByRole("button", { name: "수정 저장", exact: true }).click();
  await expect(page.getByLabel(/^본문/)).toHaveValue("## 업데이트할 새 내용");
  await expect
    .poll(
      async () =>
        (await (await reader.request.get(`/api/public/documents/${slug}`)).json()).renderedHtml
    )
    .toContain("업데이트할 새 내용");
  await page.getByRole("link", { name: "← 글 관리", exact: true }).click();
  await page.getByLabel("글 제목 검색").fill("새 발행 흐름 검증용");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  await page.getByRole("button", { name: "발행", exact: true }).click();
  await expect(page.locator("li").filter({ hasText: "새 발행 흐름 검증용 글" })).toHaveCount(1);
  await page.getByRole("button", { name: "초안", exact: true }).click();
  await expect(page.getByText("이 조건에 맞는 글이 없습니다.")).toBeVisible();
  await reader.close();
});

test("Markdown preview retry keeps the unsaved text", async ({
  page,
}) => {
  await login(page);
  await page.goto("/workspace/write");
  await page.getByLabel(/^제목/).fill("미리보기 실패 복구 검증");
  await page.getByLabel(/^본문/).fill("실패해도 유지해야 할 원고");
  let creates = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/api/workspace/documents"
    )
      creates++;
  });
  const preview = page.getByRole("region", { name: "작성 미리보기" });
  const previewButton = page.getByRole("button", { name: "미리보기", exact: true });
  const writingButton = page.getByRole("button", { name: "작성", exact: true });
  await previewButton.click();
  await expect(preview).toContainText("실패해도 유지해야 할 원고");
  await writingButton.click();
  await page.route(
    "**/api/workspace/markdown-preview",
    (route) => route.fulfill({ status: 503, json: { code: "REQUEST_FAILED" } }),
    { times: 1 }
  );
  await previewButton.click();
  await expect(preview.getByRole("alert")).toBeVisible();
  await preview.getByRole("button", { name: "미리보기 다시 시도", exact: true }).click();
  await expect(preview).toContainText("실패해도 유지해야 할 원고");
  await writingButton.click();
  await expect(page.getByLabel(/^본문/)).toHaveValue("실패해도 유지해야 할 원고");
  expect(creates).toBe(0);
});

for (const lostResponse of ["connection", "gateway"] as const) {
  test(`lost ${lostResponse} creation response preserves input and blocks blind duplicate creation`, async ({
    page,
  }) => {
    await login(page);
    await page.goto("/workspace/write");
    await page.getByLabel(/^제목/).fill(`응답 유실 생성 검증 ${lostResponse}`);
    await page.getByLabel(/^본문/).fill("보존할 본문");
    await page.route(
      "**/api/workspace/documents",
      async (route) => {
        if (route.request().method() !== "POST") return route.continue();
        const result = await route.fetch();
        expect(result.status()).toBe(201);
        if (lostResponse === "gateway")
          await route.fulfill({ status: 502, json: { code: "BAD_GATEWAY" } });
        else await route.abort("failed");
      },
      { times: 1 }
    );
    await page.getByRole("button", { name: "임시저장", exact: true }).click();
    await expect(page.getByRole("link", { name: "새 탭에서 글 관리 열기" })).toBeVisible();
    await expect(page.getByLabel(/^본문/)).toHaveValue("보존할 본문");
    await expect(page.getByRole("button", { name: "임시저장", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "발행", exact: true })).toBeDisabled();
    const result = await page.request.get(
      `/api/workspace/documents?q=${encodeURIComponent(`응답 유실 생성 검증 ${lostResponse}`)}`
    );
    expect((await result.json()).totalElements).toBe(1);
  });
}

test("session expiry during first publication retains the draft and disables publishing", async ({
  page,
}) => {
  await login(page);
  await page.goto("/workspace/write");
  await page.getByLabel(/^제목/).fill("세션 만료 원고 검증");
  await page.getByLabel(/^본문/).fill("로그인이 만료돼도 남길 내용");
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  expect(
    (
      await page.request.post("/api/workspace/session/logout", {
        headers: { [owner.csrfHeaderName]: owner.csrfToken },
      })
    ).ok()
  ).toBe(true);
  await page.getByRole("button", { name: "발행", exact: true }).click();
  await expect(page.getByRole("link", { name: "새 탭에서 다시 로그인" })).toBeVisible();
  await expect(page.getByLabel(/^본문/)).toHaveValue("로그인이 만료돼도 남길 내용");
  await expect(page.getByRole("button", { name: "발행", exact: true })).toBeDisabled();
});
