import { expandWritingSettings } from "./owner-login";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

test("new draft retains classification and series selection through a failed connection retry", async ({
  page,
  browser,
}) => {
  await login(page);
  const request = page.context().request;
  const owner = await (await request.get("/api/workspace/owner")).json();
  const pathResponse = await request.post("/api/workspace/reading-paths", {
    headers: { [owner.csrfHeaderName]: owner.csrfToken },
    data: {
      title: "Authoring placement QA series",
      introduction: "Private fixture",
      audience: "QA",
      documentIds: [],
    },
  });
  expect(pathResponse.status()).toBe(201);
  const path = await pathResponse.json();
  await page.goto("/workspace/documents/new");
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:Title|제목)/).fill("Preselected placement QA draft");
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:Markdown|본문)/).fill("## Private placement fixture");
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:New tag|새 분류)/, { exact: true }).fill("Placement private category");
  await expandWritingSettings(page);
  await page.getByRole("button", { name: /^(?:Add tag|분류 추가)$/, exact: true }).click();
  await expandWritingSettings(page);
  await page.getByLabel("추가할 시리즈").selectOption(path.id);
  let releaseInitialTags!: () => void;
  const initialTagsGate = new Promise<void>((resolve) => {
    releaseInitialTags = resolve;
  });
  await page.route("**/api/workspace/documents/*/tags", async (route) => {
    if (route.request().method() === "GET") await initialTagsGate;
    await route.continue();
  });
  await expandWritingSettings(page);
  await page
    .getByRole("button", { name: /^(?:Create private document|초안 저장|임시저장)$/ })
    .click();
  await expandWritingSettings(page);
  await expect(page.getByText("본문을 저장했습니다.", { exact: false })).toBeVisible();
  await expandWritingSettings(page);
  await expect(page.getByLabel("추가할 시리즈")).toHaveValue(path.id);
  await expect(
    page.getByRole("button", { name: "Remove tag Placement private category" })
  ).toBeVisible();
  const editorLink = page.getByRole("link", { name: "저장된 글 편집 화면 열기" });
  const id = (await editorLink.getAttribute("href"))!.split("/").at(-1)!;
  await expandWritingSettings(page);
  await expect(
    page.getByRole("button", { name: /^(?:Save tags|분류 저장)$/, exact: true })
  ).toBeDisabled();
  releaseInitialTags();
  await expandWritingSettings(page);
  await expect(
    page.getByRole("button", { name: /^(?:Save tags|분류 저장)$/, exact: true })
  ).toBeEnabled();
  await page.unroute("**/api/workspace/documents/*/tags");
  await expandWritingSettings(page);
  await page.getByRole("button", { name: /^(?:Save tags|분류 저장)$/, exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByText("Tags saved.", { exact: false })).toBeVisible();
  await page.route(`**/api/workspace/reading-paths/${path.id}`, async (route) => {
    if (route.request().method() === "PUT") {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: '{"code":"UNAVAILABLE"}',
      });
    } else await route.continue();
  });
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "시리즈 연결 저장", exact: true }).click();
  await expect(
    page.getByText("시리즈 연결을 저장하지 못했습니다.", { exact: false })
  ).toBeVisible();
  expect((await request.get(`/api/workspace/documents/${id}`)).status()).toBe(200);
  await page.unroute(`**/api/workspace/reading-paths/${path.id}`);
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "시리즈 연결 저장", exact: true }).click();
  await expect(
    page.getByText("시리즈 작업본의 마지막에 추가했습니다.", { exact: false })
  ).toBeVisible();
  const updated = await (await request.get(`/api/workspace/reading-paths/${path.id}`)).json();
  expect(updated.steps.map((step: { id: string }) => step.id)).toEqual([id]);
  let releaseExistingTags!: () => void;
  const existingTagsGate = new Promise<void>((resolve) => {
    releaseExistingTags = resolve;
  });
  await page.route("**/api/workspace/documents/*/tags", async (route) => {
    if (route.request().method() === "GET") await existingTagsGate;
    await route.continue();
  });
  await editorLink.click();
  await expect(page).toHaveURL(new RegExp(`/workspace/(?:documents|write)/${id}$`));
  await expandWritingSettings(page);
  await expect(page.getByLabel(/^(?:Title|제목)/)).toHaveValue("Preselected placement QA draft");
  await expandWritingSettings(page);
  await expect(page.getByLabel("기존 분류 선택")).toBeDisabled();
  releaseExistingTags();
  await expandWritingSettings(page);
  await expect(page.getByLabel("기존 분류 선택")).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Remove tag Placement private category" })
  ).toBeVisible();
  await page.unroute("**/api/workspace/documents/*/tags");
  await expandWritingSettings(page);
  await page.getByLabel("추가할 시리즈").selectOption(path.id);
  const removed = await request.put(`/api/workspace/reading-paths/${path.id}`, {
    headers: { [owner.csrfHeaderName]: owner.csrfToken },
    data: {
      expectedRevisionNumber: updated.currentRevisionNumber,
      title: updated.title,
      introduction: updated.introduction,
      audience: updated.audience,
      documentIds: [],
    },
  });
  expect(removed.status()).toBe(200);
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "시리즈 연결 저장", exact: true }).click();
  await expect(
    page.getByText("시리즈가 변경되었거나 추가할 수 없는 상태입니다.", { exact: false })
  ).toBeVisible();
  expect(
    (await (await request.get(`/api/workspace/reading-paths/${path.id}`)).json()).steps
  ).toHaveLength(0);
  const anonymous = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  expect((await anonymous.request.get("/api/workspace/tags")).status()).toBe(401);
  const publicTags = await (await anonymous.request.get("/api/public/tags")).text();
  expect(publicTags).not.toContain("Placement private category");
  await anonymous.close();
});
