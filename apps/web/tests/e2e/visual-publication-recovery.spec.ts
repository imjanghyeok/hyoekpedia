import { expect, test } from "@playwright/test";
import { createStarterProject } from "../../src/app/workspace/visual-explanations/visual-project-types";
const fixture = "http://127.0.0.1:18081";
test.beforeEach(async ({ context, request }) => {
  await request.post(`${fixture}/api/e2e/reset`);
  await context.addCookies([
    {
      name: "KNOWLEDGE_OS_SESSION",
      value: "e2e",
      url: "http://127.0.0.1:13000",
    },
  ]);
});
for (const status of [401, 403])
  test(`unpublished visual descriptions warn before links/back/reload, and original save ${status} preserves every input`, async ({
    page,
  }) => {
    const created = await page.request.post("/api/workspace/visual-projects", {
      data: createStarterProject(),
    });
    expect(created.status()).toBe(201);
    const project = await created.json();
    await page.goto("/workspace/visual-explanations");
    await page.goto(`/workspace/visual-explanations/${project.id}`);
    const panel = page.getByRole("region", { name: "시각화 검토와 공개" });
    await panel.getByLabel("공개 시각화 제목").fill("Keep my public title");
    await panel
      .getByRole("textbox", { name: "장면 1 텍스트 설명", exact: true })
      .fill("Long private-to-review explanation");
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.getByRole("link", { name: "← Visual projects" }).click();
    await expect(page).toHaveURL(new RegExp(`${project.id}$`));
    const backDialog = page.waitForEvent("dialog");
    await page.evaluate(() => history.back());
    await (await backDialog).dismiss();
    await expect(panel.getByLabel("공개 시각화 제목")).toHaveValue("Keep my public title");
    await expect
      .poll(() => page.evaluate(() => Boolean(history.state?.["visual-editor-draft-guard"])))
      .toBe(true);
    await expect(
      panel.getByRole("textbox", { name: "장면 1 텍스트 설명", exact: true })
    ).toHaveValue("Long private-to-review explanation");
    const reloadDialog = page.waitForEvent("dialog");
    const reload = page.reload({ timeout: 2_000 }).catch(() => undefined);
    await (await reloadDialog).dismiss();
    await reload;
    await expect(
      panel.getByRole("textbox", { name: "장면 1 텍스트 설명", exact: true })
    ).toHaveValue("Long private-to-review explanation");
    await page.getByLabel("Content", { exact: true }).fill("Unsaved original text");
    await page.route(`**/api/workspace/visual-projects/${project.id}`, (route) =>
      route.request().method() === "PUT"
        ? route.fulfill({
            status,
            json: { code: status === 401 ? "AUTHENTICATION_REQUIRED" : "CSRF_VALIDATION_FAILED" },
          })
        : route.continue()
    );
    await page.getByRole("button", { name: "Save revision", exact: true }).click();
    await expect(
      page.getByText(/세션 또는 보안 토큰을 확인하세요. 원본과 공개 설명/)
    ).toBeVisible();
    await expect(page.getByLabel("Content", { exact: true })).toHaveValue("Unsaved original text");
    await expect(panel.getByLabel("공개 시각화 제목")).toHaveValue("Keep my public title");
    page.once("dialog", (dialog) => dialog.accept());
    await panel.getByRole("button", { name: "공개 설명 입력 버리기" }).click();
    await expect(panel.getByLabel("공개 시각화 제목")).toHaveValue("");
    await expect(page.getByLabel("Content", { exact: true })).toHaveValue("Unsaved original text");
  });
test("unconfirmed visual pin save times out and requires explicit server comparison without replacing the local draft", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const id = "00000000-0000-0000-0000-000000000001";
  const doc = await (await page.request.get(`/api/workspace/documents/${id}`)).json();
  const snapshot = {
    snapshotId: "00000000-0000-0000-0000-000000000077",
    slug: "reviewed",
    title: "Reviewed fixture visual",
    visibility: "PUBLIC",
    eligible: true,
    rendererVersion: "fixture",
  };
  let committed = false;
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/workspace/visual-publications/candidates?*", (route) =>
    route.fulfill({
      json: {
        items: [snapshot],
        page: 0,
        size: 10,
        totalPages: 1,
        totalElements: 1,
      },
    })
  );
  await page.route(`**/api/workspace/documents/${id}/visuals`, async (route) => {
    if (route.request().method() === "PUT") {
      committed = true;
      await pending;
      await route.abort().catch(() => undefined);
    } else
      await route.fulfill({
        json: {
          document: {
            ...doc,
            currentRevisionNumber: doc.currentRevisionNumber + (committed ? 1 : 0),
          },
          visuals: committed ? [snapshot] : [],
        },
      });
  });
  await page.goto(`/workspace/documents/${id}`);
  await page.getByLabel(/^Markdown/).fill("Preserve unknown pin save body");
  const pins = page.getByRole("region", { name: "Document visuals" });
  await pins.getByRole("button", { name: /^Add Visual Reviewed fixture visual/ }).click();
  await pins.getByRole("button", { name: "Save Visual links", exact: true }).click();
  try {
    await expect(pins.getByText(/The save response was not confirmed/)).toBeVisible({
      timeout: 35_000,
    });
  } finally {
    release();
  }
  await expect(pins.getByRole("button", { name: "Save Visual links", exact: true })).toBeDisabled();
  await pins.getByRole("button", { name: "Compare latest Visual links" }).click();
  await expect(pins.getByText(/Latest saved document revision 3/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Revision conflict" })).toBeVisible();
  await expect(page.getByLabel(/^Markdown/)).toHaveValue("Preserve unknown pin save body");
  await expect(
    pins.getByRole("button", {
      name: /^Remove Visual Reviewed fixture visual/,
    })
  ).toBeVisible();
});

test("private NOTE has no Knowledge-only visual pin controls", async ({ page }) => {
  const response = await page.request.post("/api/workspace/documents", {
    data: { type: "NOTE", title: "Synthetic note", contentMarkdown: "Private note" },
  });
  expect(response.status()).toBe(201);
  const note = await response.json();
  await page.goto(`/workspace/documents/${note.id}`);
  await expect(page.getByLabel(/^Title/)).toHaveValue("Synthetic note");
  await expect(page.getByRole("region", { name: "Document visuals" })).toHaveCount(0);
});
