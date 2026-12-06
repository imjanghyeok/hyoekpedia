import { expandWritingSettings } from "./owner-login";
import { expect, test, type Page, type BrowserContext } from "@playwright/test";

import { formatMarkdown } from "../../src/app/workspace/documents/markdown-format";
import { login } from "./owner-login";

test.setTimeout(90_000);

async function create(page: Page, title: string) {
  await page.goto("/workspace/documents/new");
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:Title|제목)/).fill(title);
  await page
    .getByLabel(/^(?:Markdown|본문)/)
    .fill("## Synthetic draft\n\nPrivate until reviewed. <script>alert(1)</script>");
  await expandWritingSettings(page);
  await page
    .getByRole("button", { name: /^(?:Create private document|초안 저장|임시저장)$/ })
    .click();
  await expect(page).toHaveURL(/\/workspace\/(?:documents|write)\/[a-f0-9-]+$/);
  await expect(page.getByRole("link", { name: "저장된 글 편집 화면 열기" })).toHaveCount(0);
  await page.getByRole("button", { name: "임시저장", exact: true }).waitFor({ state: "visible" });
  return page.url().split("/").at(-1)!;
}

async function publish(page: Page, slug: string) {
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.getByRole("button", { name: /^(?:Move to review|게시 전 검토)$/, exact: true }).click(),
  ]);
  await expandWritingSettings(page);
  // A pending save router.refresh must not be mistaken for the review command reload.
  await expect(
    page.getByRole("button", { name: /^(?:Move to review|게시 전 검토)$/, exact: true })
  ).toHaveCount(0);
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:Public slug|글 주소)/).fill(slug);
  await expandWritingSettings(page);
  await page.getByRole("button", { name: /^(?:Preview public page|공개될 글 미리보기)$/ }).click();
  await expandWritingSettings(page);
  await expect(page.getByRole("article", { name: "Public document preview" })).toBeVisible();
  await expect(page.locator("article script")).toHaveCount(0);
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.getByRole("button", { name: /^(?:Publish reviewed document|검토한 글 게시)$/ }).click(),
  ]);
  await expandWritingSettings(page);
  await expect(page.getByRole("heading", { name: "현재 공개 중인 글", exact: true })).toBeVisible();
}

async function expectDiscovery(context: BrowserContext, slug: string, included: boolean) {
  for (const path of ["/rss.xml", "/sitemap.xml"]) {
    const response = await context.request.get(path);
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
    const body = await response.text();
    if (included) expect(body).toContain(`/knowledge/${slug}`);
    else expect(body).not.toContain(`/knowledge/${slug}`);
    expect(body).not.toContain("Private until reviewed");
  }
}

async function csrf(context: BrowserContext) {
  const response = await context.request.get("/api/workspace/owner");
  expect(response.status()).toBe(200);
  const owner = await response.json();
  return { [owner.csrfHeaderName]: owner.csrfToken };
}

test("real owner commands persist revisions and publish/read/unpublish/archive/restore", async ({
  page,
  browser,
}) => {
  await login(page);
  const id = await create(page, "Real application publication");
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:Title|제목)/).fill("Revised real application publication");
  await expandWritingSettings(page);
  await page
    .getByLabel(/^(?:Change reason|수정 메모 \(선택\))/, { exact: true })
    .fill("Synthetic integration revision");
  await expandWritingSettings(page);
  await page
    .getByRole("button", { name: /^(?:Save revision|본문 저장|임시저장)$/, exact: true })
    .click();
  await expandWritingSettings(page);
  await expect(
    page.getByText(/^(?:Saved revision 2\.|본문을 저장했습니다\. \(버전 2\))$/, { exact: true })
  ).toBeVisible();
  const revision = await page.context().request.get(`/api/workspace/documents/${id}/revisions/1`);
  expect((await revision.json()).title).toBe("Real application publication");
  const history = await page.context().newPage();
  await history.goto(`/workspace/documents/${id}/revisions/1`);
  await expect(
    history.getByRole("heading", { level: 1, name: "버전 1: Real application publication" })
  ).toBeVisible();
  await history.close();
  const reader = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  expect((await reader.request.get(`/api/workspace/documents/${id}`)).status()).toBe(401);
  const privateList = await (await reader.request.get("/api/public/documents?size=100")).json();
  expect(
    privateList.items.some((item: { title: string }) => item.title.includes("real application"))
  ).toBe(false);
  await expectDiscovery(reader, "real-application-publication", false);
  await publish(page, "real-application-publication");
  await expectDiscovery(reader, "real-application-publication", true);
  const publicPage = await reader.newPage();
  await publicPage.goto("/knowledge/real-application-publication");
  await expect(
    publicPage.getByRole("heading", { level: 1, name: "Revised real application publication" })
  ).toBeVisible();
  await expect(publicPage.locator("article script")).toHaveCount(0);
  const publicResponse = await reader.request.get(
    "/api/public/documents/real-application-publication"
  );
  expect(publicResponse.headers()["cache-control"]).toContain("must-revalidate");
  const publicBody = await publicResponse.json();
  expect(publicBody).not.toHaveProperty("contentMarkdown");
  expect(publicBody).not.toHaveProperty("ownerProviderId");
  page.once("dialog", (dialog) => dialog.accept());
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.getByRole("button", { name: /^(?:Unpublish now|공개 중단)$/ }).click(),
  ]);
  await expandWritingSettings(page);
  await expect(
    page.getByRole("button", { name: /^(?:Move to review|게시 전 검토)$/, exact: true })
  ).toBeVisible();
  expect(
    (await reader.request.get("/api/public/documents/real-application-publication")).status()
  ).toBe(404);
  await expectDiscovery(reader, "real-application-publication", false);
  const unpublishedList = await (await reader.request.get("/api/public/documents")).json();
  expect(
    unpublishedList.items.some(
      (item: { slug: string }) => item.slug === "real-application-publication"
    )
  ).toBe(false);
  expect((await publicPage.goto("/knowledge/real-application-publication"))?.status()).toBe(404);
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.getByRole("button", { name: /^(?:Archive|보관)$/, exact: true }).click(),
  ]);
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.getByRole("button", { name: /^(?:Restore as draft|초안으로 복원)$/, exact: true }).click(),
  ]);
  await expandWritingSettings(page);
  await expect(
    page.getByRole("button", { name: /^(?:Move to review|게시 전 검토)$/, exact: true })
  ).toBeVisible();
  const restored = await (
    await page.context().request.get(`/api/workspace/documents/${id}`)
  ).json();
  expect(restored.lifecycle).toBe("DRAFT");
  expect(restored.slug).toBe("real-application-publication");
  await reader.close();
});

test("unlisted/private discovery, wrong password, CSRF and invalidated session remain denied", async ({
  page,
  browser,
}) => {
  await login(page);
  const id = await create(page, "Unlisted integration document");
  const auth = await csrf(page.context());
  const path = `/api/workspace/documents/${id}`;
  expect(
    (
      await page.request.post(path + "/review", {
        headers: auth,
        data: { expectedRevisionNumber: 1 },
      })
    ).status()
  ).toBe(200);
  expect(
    (
      await page.request.post(path + "/publish", {
        headers: auth,
        data: {
          expectedRevisionNumber: 2,
          slug: "unlisted-integration-document",
          visibility: "UNLISTED",
        },
      })
    ).status()
  ).toBe(400);
  const anonymous = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  expect(
    (await anonymous.request.get("/api/public/documents/unlisted-integration-document")).status()
  ).toBe(404);
  await expectDiscovery(anonymous, "unlisted-integration-document", false);
  const listed = await (await anonymous.request.get("/api/public/documents?size=100")).json();
  expect(
    listed.items.some((item: { slug: string }) => item.slug === "unlisted-integration-document")
  ).toBe(false);
  expect(
    (
      await page.context().request.post(`/api/workspace/documents/${id}/unpublish`, {
        data: { expectedRevisionNumber: 3 },
      })
    ).status()
  ).toBe(403);
  const staleCookies = await page.context().cookies();
  const headers = await csrf(page.context());
  expect(
    (await page.context().request.post("/api/workspace/session/logout", { headers })).status()
  ).toBe(204);
  await page.context().addCookies(staleCookies);
  expect((await page.context().request.get("/api/workspace/owner")).status()).toBe(401);
  expect((await anonymous.request.post("/api/workspace/documents", { data: {} })).status()).toBe(
    401
  );
  const otherPage = await anonymous.newPage();
  const badLogin = await login(otherPage, "WrongSyntheticPassword-OnlyForTests!");
  expect(badLogin.status()).toBe(401);
  expect((await badLogin.json()).code).toBe("OWNER_LOGIN_FAILED");
  expect((await anonymous.request.get("/api/workspace/owner")).status()).toBe(401);
  const legacyOAuth = await anonymous.request.get("/oauth2/authorization/github", {
    maxRedirects: 0,
  });
  expect([401, 403, 404]).toContain(legacyOAuth.status());
  expect((await anonymous.request.get("/api/workspace/owner")).status()).toBe(401);
  await anonymous.close();
});

test("real stale revision rejection and interrupted save preserve the editor draft", async ({
  page,
}) => {
  await login(page);
  const id = await create(page, "Concurrent integration document");
  const stalePage = await page.context().newPage();
  await stalePage.goto(`/workspace/documents/${id}`);
  await stalePage.getByLabel(/^(?:Title|제목)/).fill("Retained losing edit");
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:Title|제목)/).fill("Winning edit");
  await expandWritingSettings(page);
  await page
    .getByRole("button", { name: /^(?:Save revision|본문 저장|임시저장)$/, exact: true })
    .click();
  await expandWritingSettings(page);
  await expect(
    page.getByText(/^(?:Saved revision 2\.|본문을 저장했습니다\. \(버전 2\))$/, { exact: true })
  ).toBeVisible();
  const failure = stalePage.waitForResponse((response) => response.request().method() === "PUT");
  await stalePage
    .getByRole("button", { name: /^(?:Save revision|본문 저장|임시저장)$/, exact: true })
    .click();
  expect((await failure).status()).toBe(409);
  await expect(stalePage.getByLabel(/^(?:Title|제목)/)).toHaveValue("Retained losing edit");
  expect(
    (await (await page.context().request.get(`/api/workspace/documents/${id}`)).json()).title
  ).toBe("Winning edit");
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:Title|제목)/).fill("Network-interrupted draft");
  await page.route(`**/api/workspace/documents/${id}`, (route) =>
    route.request().method() === "PUT" ? route.abort() : route.continue()
  );
  await expandWritingSettings(page);
  await page
    .getByRole("button", { name: /^(?:Save revision|본문 저장|임시저장)$/, exact: true })
    .click();
  await expect(
    page.getByText(
      "저장 결과를 확인하지 못했습니다. 원고는 남아 있습니다. 최신 글과 비교한 뒤 다시 저장하세요."
    )
  ).toBeVisible();
  await expandWritingSettings(page);
  await expect(page.getByLabel(/^(?:Title|제목)/)).toHaveValue("Network-interrupted draft");
  await stalePage.close();
});

test("working edits preserve the public snapshot until explicit reviewed republication", async ({
  page,
  browser,
}) => {
  await login(page);
  await create(page, "Snapshot original title");
  const slug = "snapshot-republication";
  await publish(page, slug);
  const reader = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  const readPublic = async () => {
    const response = await reader.request.get(`/api/public/documents/${slug}`);
    expect(response.status()).toBe(200);
    return response.json();
  };
  const original = await readPublic();
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:Title|제목)/).fill("Snapshot revised title");
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:Markdown|본문)/).fill("## Revised body\n\nUnpublished working text.");
  await expandWritingSettings(page);
  await page
    .getByRole("button", { name: /^(?:Save revision|본문 저장|임시저장)$/, exact: true })
    .click();
  await expandWritingSettings(page);
  await expect(
    page.getByText(/^(?:Saved revision 4\.|본문을 저장했습니다\. \(버전 4\))$/, { exact: true })
  ).toBeVisible();
  expect(await readPublic()).toEqual(original);
  const search = await reader.request.get("/api/public/documents?q=Snapshot%20revised");
  expect((await search.json()).items).toEqual([]);
  expect(await (await reader.request.get("/rss.xml")).text()).not.toContain(
    "Snapshot revised title"
  );
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.getByRole("button", { name: /^(?:Review working revision|저장한 변경 검토)$/ }).click(),
  ]);
  await expandWritingSettings(page);
  await expect(page.getByLabel(/^(?:Public slug|글 주소)/)).not.toBeEditable();
  await expandWritingSettings(page);
  await page.getByRole("button", { name: /^(?:Preview public page|공개될 글 미리보기)$/ }).click();
  await expect(page.getByRole("article", { name: "Public document preview" })).toContainText(
    "Unpublished working text."
  );
  expect(await readPublic()).toEqual(original);
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page
      .getByRole("button", { name: /^(?:Republish reviewed document|검토한 수정 게시)$/ })
      .click(),
  ]);
  await expandWritingSettings(page);
  await expect(page.getByText("공개본: 버전 6 · 작업본: 버전 6")).toBeVisible();
  const revised = await readPublic();
  expect(revised.title).toBe("Snapshot revised title");
  expect(revised.renderedHtml).toContain("Unpublished working text.");
  expect(revised.slug).toBe(original.slug);
  expect(revised.publishedAt).toBe(original.publishedAt);
  expect(revised.updatedAt).not.toBe(original.updatedAt);
  page.once("dialog", (dialog) => dialog.accept());
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.getByRole("button", { name: /^(?:Unpublish now|공개 중단)$/ }).click(),
  ]);
  await expandWritingSettings(page);
  await expect(
    page.getByRole("button", { name: /^(?:Move to review|게시 전 검토)$/, exact: true })
  ).toBeVisible();
  expect((await reader.request.get(`/api/public/documents/${slug}`)).status()).toBe(404);
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.getByRole("button", { name: /^(?:Move to review|게시 전 검토)$/, exact: true }).click(),
  ]);
  await expandWritingSettings(page);
  await expect(page.getByLabel(/^(?:Public slug|글 주소)/)).toHaveValue(slug);
  await expandWritingSettings(page);
  await expect(page.getByLabel(/^(?:Public slug|글 주소)/)).not.toBeEditable();
  await reader.close();
});

test("unsaved authoring preview renders safely without persisting or approving content", async ({
  page,
}) => {
  await login(page);
  const id = await create(page, "Authoring preview integration");
  const before = await (await page.request.get(`/api/workspace/documents/${id}`)).json();
  const codeSample = "```js\nlet value = 1;\n```";
  const inlineSample = " `inline` ";
  const source =
    "## Unsaved authoring heading\n\n**Unsaved bold**\n\n<script>alert(1)</script>\n\n" +
    formatMarkdown(inlineSample, 0, inlineSample.length, "code").text +
    "\n" +
    formatMarkdown(codeSample, 0, codeSample.length, "code").text;
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:Markdown|본문)/).fill(source);
  const preview = page.getByLabel("Unsaved Markdown rendering");
  await expect(preview.getByRole("heading", { name: "Unsaved authoring heading" })).toBeVisible();
  await expect(preview.locator("strong")).toHaveText("Unsaved bold");
  await expect(preview.locator("script")).toHaveCount(0);
  expect(await preview.locator("p code").textContent()).toBe(inlineSample);
  expect(await preview.locator("pre code").textContent()).toBe(codeSample + "\n");
  const after = await (await page.request.get(`/api/workspace/documents/${id}`)).json();
  expect(after).toEqual(before);
  expect(after.publicationReviewed).toBe(false);
  expect(after.visibility).toBe("PRIVATE");
  await expandWritingSettings(page);
  await page
    .getByRole("button", { name: /^(?:Save revision|본문 저장|임시저장)$/, exact: true })
    .click();
  await expandWritingSettings(page);
  await expect(
    page.getByText(/^(?:Saved revision 2\.|본문을 저장했습니다\. \(버전 2\))$/, { exact: true })
  ).toBeVisible();
  const saved = await (await page.request.get(`/api/workspace/documents/${id}`)).json();
  expect(saved.contentMarkdown).toBe(source);
  expect(saved.publicationReviewed).toBe(false);
});

test("managed image upload stays private until the published snapshot references it", async ({
  page,
  browser,
}) => {
  await login(page);
  const id = await create(page, "Managed image integration");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAABLAAAAACCAIAAADHDrL1AAAAKElEQVR4nO3OQQ0AAAgEoItjPCMZ1Rg+ZCMAqR4AAAAeyvkAAACAEwtfNW2maINeoQAAAABJRU5ErkJggg==",
    "base64"
  );
  await page
    .getByLabel("Choose image")
    .setInputFiles({ name: "diagram.png", mimeType: "image/png", buffer: png });
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "Upload image", exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByText(/Image uploaded privately/)).toBeVisible();
  const assets = await (await page.request.get(`/api/workspace/documents/${id}/assets`)).json();
  expect(assets).toHaveLength(1);
  const asset = assets[0];
  expect((await page.request.get(asset.previewUrl)).status()).toBe(200);
  const reader = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  expect((await reader.request.get(`/api/public/assets/${asset.id}`)).status()).toBe(404);
  expect((await reader.request.get(asset.previewUrl)).status()).toBe(401);
  await expandWritingSettings(page);
  await page.getByLabel("Alternative text for image 1").fill("Architecture diagram");
  const markdown = page.getByLabel(/^(?:Markdown|본문)/);
  await markdown.fill("## Managed image\n\n");
  await markdown.press("ControlOrMeta+End");
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "Insert image 1", exact: true }).click();
  await expect(
    page.getByLabel("Unsaved Markdown rendering").getByRole("img", { name: "Architecture diagram" })
  ).toBeVisible();
  await expandWritingSettings(page);
  await page
    .getByRole("button", { name: /^(?:Save revision|본문 저장|임시저장)$/, exact: true })
    .click();
  await expandWritingSettings(page);
  await expect(
    page.getByText(/^(?:Saved revision 2\.|본문을 저장했습니다\. \(버전 2\))$/, { exact: true })
  ).toBeVisible();
  await publish(page, "managed-image-integration");
  const publicPage = await reader.newPage();
  await publicPage.goto("/knowledge/managed-image-integration");
  const image = publicPage.getByRole("img", { name: "Architecture diagram" });
  await expect(image).toBeVisible();
  await publicPage.setViewportSize({ width: 375, height: 812 });
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBe(1200);
  expect(
    await publicPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  ).toBe(true);
  await expect(image).toHaveAttribute("src", `/api/public/assets/${asset.id}`);
  const publicImage = await reader.request.get(`/api/public/assets/${asset.id}`);
  expect(publicImage.status()).toBe(200);
  expect(publicImage.headers()["cache-control"]).toContain("no-store");
  page.once("dialog", (dialog) => dialog.accept());
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "Delete image 1", exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByText(/This image is referenced by the saved working draft/)).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.getByRole("button", { name: /^(?:Unpublish now|공개 중단)$/ }).click(),
  ]);
  await expandWritingSettings(page);
  await expect(
    page.getByRole("button", { name: /^(?:Move to review|게시 전 검토)$/, exact: true })
  ).toBeVisible();
  expect((await reader.request.get(`/api/public/assets/${asset.id}`)).status()).toBe(404);
  await markdown.fill("Image removed from working draft");
  await expandWritingSettings(page);
  await page
    .getByRole("button", { name: /^(?:Save revision|본문 저장|임시저장)$/, exact: true })
    .click();
  await expandWritingSettings(page);
  await expect(page.getByText(/본문을 저장했습니다/)).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "Delete image 1", exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByText("Image deleted. Your Markdown was not modified.")).toBeVisible();
  expect((await page.request.get(asset.previewUrl)).status()).toBe(404);
  await reader.close();
});

test("working tags preserve dirty text and change public filters only on explicit republication", async ({
  page,
  browser,
}) => {
  await login(page);
  const id = await create(page, "Tagged integration article");
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.getByRole("button", { name: /^(?:Move to review|게시 전 검토)$/, exact: true }).click(),
  ]);
  await expandWritingSettings(page);
  await expect(
    page.getByRole("button", { name: /^(?:Preview public page|공개될 글 미리보기)$/ })
  ).toBeVisible();
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:Markdown|본문)/).fill("## Dirty body kept through tag save");
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:New tag|새 분류)/, { exact: true }).fill("Browser tag alpha");
  await expandWritingSettings(page);
  await page.getByRole("button", { name: /^(?:Add tag|분류 추가)$/, exact: true }).click();
  await expandWritingSettings(page);
  await page.getByRole("button", { name: /^(?:Save tags|분류 저장)$/, exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByText(/Tags saved. Unsaved document text remains here/)).toBeVisible();
  await expandWritingSettings(page);
  await expect(page.getByLabel(/^(?:Markdown|본문)/)).toHaveValue(
    "## Dirty body kept through tag save"
  );
  const afterTags = await (await page.request.get(`/api/workspace/documents/${id}`)).json();
  expect(afterTags.currentRevisionNumber).toBe(3);
  expect(afterTags.lifecycle).toBe("DRAFT");
  expect(afterTags.publicationReviewed).toBe(false);
  await expandWritingSettings(page);
  await expect(
    page.getByRole("button", { name: /^(?:Move to review|게시 전 검토)$/, exact: true })
  ).toBeVisible();
  await expandWritingSettings(page);
  await expect(
    page.getByRole("button", { name: /^(?:Preview public page|공개될 글 미리보기)$/ })
  ).toHaveCount(0);
  expect(afterTags.contentMarkdown).not.toBe("## Dirty body kept through tag save");
  const reader = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  expect(await (await reader.request.get("/api/public/tags")).text()).not.toContain(
    "Browser tag alpha"
  );
  await expandWritingSettings(page);
  await page
    .getByRole("button", { name: /^(?:Save revision|본문 저장|임시저장)$/, exact: true })
    .click();
  await expandWritingSettings(page);
  await expect(
    page.getByText(/^(?:Saved revision 4\.|본문을 저장했습니다\. \(버전 4\))$/, { exact: true })
  ).toBeVisible();
  await publish(page, "tagged-integration-article");
  const publicPage = await reader.newPage();
  await publicPage.goto("/knowledge/tagged-integration-article");
  await expect(
    publicPage
      .getByRole("navigation", { name: "Article tags" })
      .getByRole("link", { name: "Browser tag alpha" })
  ).toBeVisible();
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "Remove tag Browser tag alpha" }).click();
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:New tag|새 분류)/, { exact: true }).fill("Browser tag beta");
  await expandWritingSettings(page);
  await page.getByRole("button", { name: /^(?:Add tag|분류 추가)$/, exact: true }).click();
  await expandWritingSettings(page);
  await page.getByRole("button", { name: /^(?:Save tags|분류 저장)$/, exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByText(/Tags saved. Unsaved document text remains here/)).toBeVisible();
  expect(await (await reader.request.get("/api/public/tags")).text()).toContain(
    "Browser tag alpha"
  );
  expect(await (await reader.request.get("/api/public/tags")).text()).not.toContain(
    "Browser tag beta"
  );
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.getByRole("button", { name: /^(?:Review working revision|저장한 변경 검토)$/ }).click(),
  ]);
  await expandWritingSettings(page);
  await page.getByRole("button", { name: /^(?:Preview public page|공개될 글 미리보기)$/ }).click();
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page
      .getByRole("button", { name: /^(?:Republish reviewed document|검토한 수정 게시)$/ })
      .click(),
  ]);
  await expandWritingSettings(page);
  await expect(page.getByText("공개본: 버전 9 · 작업본: 버전 9")).toBeVisible();
  await publicPage.goto("/search?tag=browser+tag+beta");
  await expect(publicPage.getByLabel("태그로 좁히기")).toHaveValue("browser tag beta");
  await expect(
    publicPage.getByRole("link", { name: "Tagged integration article", exact: true })
  ).toBeVisible();
  expect(await (await reader.request.get("/api/public/tags")).text()).not.toContain(
    "Browser tag alpha"
  );
  page.once("dialog", (dialog) => dialog.accept());
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.getByRole("button", { name: /^(?:Unpublish now|공개 중단)$/ }).click(),
  ]);
  await expandWritingSettings(page);
  await expect(
    page.getByRole("button", { name: /^(?:Move to review|게시 전 검토)$/, exact: true })
  ).toBeVisible();
  expect(await (await reader.request.get("/api/public/tags")).text()).not.toContain(
    "Browser tag beta"
  );
  await reader.close();
});

test("real related article selection preserves drafts and publishes only approved links", async ({
  page,
  browser,
}) => {
  await login(page);
  const targetId = await create(page, "Related integration target");
  await publish(page, "related-integration-target");
  const hiddenId = await create(page, "Private relation target");
  await publish(page, "private-relation-target");
  const hidden = await (await page.request.get(`/api/workspace/documents/${hiddenId}`)).json();
  const withdrawn = await page.request.post(`/api/workspace/documents/${hiddenId}/unpublish`, {
    headers: await csrf(page.context()),
    data: { expectedRevisionNumber: hidden.currentRevisionNumber },
  });
  expect(withdrawn.status()).toBe(200);
  const sourceId = await create(page, "Related integration source");
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.getByRole("button", { name: /^(?:Move to review|게시 전 검토)$/, exact: true }).click(),
  ]);
  await expandWritingSettings(page);
  await page.getByLabel(/^(?:Markdown|본문)/).fill("## Unsaved related source body");
  await expandWritingSettings(page);
  await page.getByLabel("Find related articles").fill("relation");
  await expandWritingSettings(page);
  await page.getByLabel("Find related articles").press("Enter");
  await page
    .getByRole("button", { name: "Add related Private relation target", exact: true })
    .click();
  await expandWritingSettings(page);
  await page.getByLabel("Find related articles").fill("Related integration target");
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "Search related articles" }).click();
  await page
    .getByRole("button", { name: "Add related Related integration target", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Move Related integration target up", exact: true })
    .click();
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "Save related links", exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByText(/Related links saved./)).toBeVisible();
  await expandWritingSettings(page);
  await expect(page.getByLabel(/^(?:Markdown|본문)/)).toHaveValue("## Unsaved related source body");
  let source = await (await page.request.get(`/api/workspace/documents/${sourceId}`)).json();
  expect(source.lifecycle).toBe("DRAFT");
  expect(source.publicationReviewed).toBe(false);
  expect(source.contentMarkdown).not.toContain("Unsaved related source body");
  await expandWritingSettings(page);
  await page
    .getByRole("button", { name: /^(?:Save revision|본문 저장|임시저장)$/, exact: true })
    .click();
  await expandWritingSettings(page);
  await expect(
    page.getByText(/^(?:Saved revision 4\.|본문을 저장했습니다\. \(버전 4\))$/, { exact: true })
  ).toBeVisible();
  await publish(page, "related-integration-source");
  const anonymous = await browser.newContext();
  const reader = await anonymous.newPage();
  await reader.goto("/knowledge/related-integration-source");
  const related = reader.getByRole("navigation", { name: "함께 읽을 저널", exact: true });
  await expect(
    related.getByRole("link", { name: "Related integration target", exact: true })
  ).toBeVisible();
  await expect(related).not.toContainText("Private relation target");
  await related.getByRole("link", { name: "Related integration target", exact: true }).click();
  await expect(reader).toHaveURL(/\/knowledge\/related-integration-target$/);
  await page
    .getByRole("button", { name: "Remove related Related integration target", exact: true })
    .click();
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "Save related links", exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByText(/Related links saved./)).toBeVisible();
  const before = await anonymous.request.get(
    "/api/public/documents/related-integration-source/related"
  );
  expect((await before.json()).map((item: { slug: string }) => item.slug)).toEqual([
    "related-integration-target",
  ]);
  const headers = await csrf(page.context());
  const target = await (await page.request.get(`/api/workspace/documents/${targetId}`)).json();
  expect(
    (
      await page.request.post(`/api/workspace/documents/${targetId}/unpublish`, {
        headers,
        data: {
          expectedRevisionNumber: target.currentRevisionNumber,
          changeReason: "Related visibility regression",
        },
      })
    ).status()
  ).toBe(200);
  expect(
    await (
      await anonymous.request.get("/api/public/documents/related-integration-source/related")
    ).json()
  ).toEqual([]);
  await reader.goto("/knowledge/related-integration-source");
  await expect(reader.getByRole("navigation", { name: "함께 읽을 저널", exact: true })).toHaveCount(
    0
  );
  await expandWritingSettings(page);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page
      .getByRole("button", { name: /^(?:Review working revision|저장한 변경 검토)$/, exact: true })
      .click(),
  ]);
  await expandWritingSettings(page);
  await page
    .getByRole("button", { name: /^(?:Preview public page|공개될 글 미리보기)$/, exact: true })
    .click();
  await expandWritingSettings(page);
  await expect(page.getByRole("article", { name: "Public document preview" })).toBeVisible();
  const publishedResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/workspace/documents/${sourceId}/publish`) &&
      response.request().method() === "POST"
  );
  await expandWritingSettings(page);
  await page
    .getByRole("button", {
      name: /^(?:Republish reviewed document|검토한 수정 게시)$/,
      exact: true,
    })
    .click();
  expect((await publishedResponse).status()).toBe(200);
  await expandWritingSettings(page);
  await expect(page.getByRole("heading", { name: "현재 공개 중인 글", exact: true })).toBeVisible();
  const saved = await (
    await page.request.get(`/api/workspace/documents/${sourceId}/related`)
  ).json();
  expect(saved.relatedDocuments.map((item: { id: string }) => item.id)).toEqual([hiddenId]);
  source = await (await page.request.get(`/api/workspace/documents/${sourceId}`)).json();
  expect(source.publicationReviewed).toBe(false);
  expect(source.publishedRevisionNumber).toBe(source.currentRevisionNumber);
  expect(source.hasUnpublishedChanges).toBe(false);
  const unpublishedTarget = await (
    await page.request.get(`/api/workspace/documents/${targetId}`)
  ).json();
  expect(
    (
      await page.request.post(`/api/workspace/documents/${targetId}/review`, {
        headers,
        data: { expectedRevisionNumber: unpublishedTarget.currentRevisionNumber },
      })
    ).status()
  ).toBe(200);
  const reviewedTarget = await (
    await page.request.get(`/api/workspace/documents/${targetId}`)
  ).json();
  expect(
    (
      await page.request.post(`/api/workspace/documents/${targetId}/publish`, {
        headers,
        data: {
          expectedRevisionNumber: reviewedTarget.currentRevisionNumber,
          slug: "related-integration-target",
          visibility: "PUBLIC",
        },
      })
    ).status()
  ).toBe(200);
  expect(
    await (
      await anonymous.request.get("/api/public/documents/related-integration-source/related")
    ).json()
  ).toEqual([]);
  await anonymous.close();
});
