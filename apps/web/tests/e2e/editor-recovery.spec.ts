import { expect, test } from "@playwright/test";

test.beforeEach(async ({ context, request }) => {
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
  await context.addCookies([
    { name: "KNOWLEDGE_OS_SESSION", value: "e2e", url: "http://127.0.0.1:13000" },
  ]);
});

for (const [status, code] of [
  [401, "AUTHENTICATION_REQUIRED"],
  [403, "CSRF_TOKEN_INVALID"],
] as const) {
  test(`${code} retains draft and refreshes CSRF before explicit retry`, async ({ page }) => {
    const tokens: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/api/workspace/documents"))
        tokens.push(request.headers()["x-csrf-token"]);
    });
    await page.goto("/workspace/documents/new");
    await page.getByLabel(/^Title/).fill("Retained draft");
    await page.getByLabel(/^Markdown/).fill("Private content remains in memory");
    await page.route(
      "**/api/workspace/documents",
      (route) => route.fulfill({ status, json: { code } }),
      { times: 1 }
    );
    await page.getByRole("button", { name: "Create private document" }).click();
    await expect(page).toHaveURL(/\/new$/);
    await expect(page.getByLabel(/^Markdown/)).toHaveValue("Private content remains in memory");
    await expect(page.getByRole("link", { name: "Sign in again in a new tab" })).toHaveAttribute(
      "rel",
      "noopener noreferrer"
    );
    await page.route("**/api/workspace/owner", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        json: { ...(await response.json()), csrfToken: "refreshed-fixture-csrf" },
      });
    });
    await page.getByRole("button", { name: "Check session and retry" }).click();
    await page.getByRole("button", { name: "Create private document" }).click();
    await expect(page).not.toHaveURL(/\/new$/);
    expect(tokens.at(-1)).toBe("refreshed-fixture-csrf");
  });
}

test("opt-in recovery survives reload, restores explicitly and clears on save", async ({
  page,
}) => {
  await page.goto("/workspace/documents/new");
  await page.getByLabel(/^Title/).fill("Recover me");
  await page.getByLabel(/^Markdown/).fill("PRIVATE-RECOVERY-CONTENT");
  expect(
    await page.evaluate(
      () =>
        Object.keys(sessionStorage).filter((key) => key.startsWith("knowledge-os:private-draft:"))
          .length
    )
  ).toBe(0);
  await page.getByLabel("Keep a recovery copy in this tab").check();
  await expect
    .poll(() =>
      page.evaluate(() => sessionStorage.getItem("knowledge-os:private-draft:local:1:new"))
    )
    .toContain("PRIVATE-RECOVERY-CONTENT");
  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(page.getByLabel(/^Markdown/)).toHaveValue("");
  await page.getByRole("button", { name: "Restore recovery copy" }).click();
  await expect(page.getByLabel(/^Markdown/)).toHaveValue("PRIVATE-RECOVERY-CONTENT");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Markdown" }).click();
  expect((await download).suggestedFilename()).toBe("private-draft.md");
  await page.getByRole("button", { name: "Create private document" }).click();
  await expect(page).not.toHaveURL(/\/new$/);
  expect(
    await page.evaluate(() => sessionStorage.getItem("knowledge-os:private-draft:local:1:new"))
  ).toBeNull();
});

test("stale revision requires comparison and explicit draft selection", async ({ page }) => {
  const id = "00000000-0000-0000-0000-000000000001";
  await page.goto(`/workspace/documents/${id}`);
  await page.getByLabel(/^Markdown/).fill("My unsaved work");
  await page.request.put(`/api/workspace/documents/${id}`, {
    data: {
      expectedRevisionNumber: 2,
      title: "Other edit",
      summary: "Newer summary",
      contentMarkdown: "Newer server content",
      lifecycle: "DRAFT",
      knowledgeMaturity: "SEED",
    },
  });
  await page.getByRole("button", { name: "Save revision" }).click();
  await expect(page.getByLabel(/^Markdown/)).toHaveValue("My unsaved work");
  await expect(page.getByRole("button", { name: "Save revision" })).toBeDisabled();
  await page.getByRole("button", { name: "Load latest revision for comparison" }).click();
  await expect(page.getByText("Newer server content", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Keep my draft on latest revision" }).click();
  await page.getByRole("button", { name: "Save revision" }).click();
  await expect(page.getByText("Saved revision 4.", { exact: true })).toBeVisible();
});

test("discard and logout clear opt-in storage without touching unrelated data", async ({
  page,
}) => {
  await page.goto("/workspace/documents/new");
  await page.getByLabel(/^Markdown/).fill("Discard me");
  await page.getByLabel("Keep a recovery copy in this tab").check();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Discard unsaved draft" }).click();
  await expect(page.getByLabel(/^Markdown/)).toHaveValue("");
  expect(
    await page.evaluate(
      () =>
        Object.keys(sessionStorage).filter((key) => key.startsWith("knowledge-os:private-draft:"))
          .length
    )
  ).toBe(0);
  await page.goto("/workspace");
  await page.evaluate(() => {
    sessionStorage.setItem("knowledge-os:private-draft:local:1:test", "private");
    sessionStorage.setItem("unrelated", "keep");
  });
  await page.getByRole("button", { name: "Sign out" }).click();
  expect(
    await page.evaluate(() => sessionStorage.getItem("knowledge-os:private-draft:local:1:test"))
  ).toBeNull();
  expect(await page.evaluate(() => sessionStorage.getItem("unrelated"))).toBe("keep");
});

test("network failure preserves content and denied tab storage has explicit warning", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Blocked", "SecurityError");
    };
  });
  await page.goto("/workspace/documents/new");
  await page.getByLabel(/^Markdown/).fill("Do not lose this network failure draft");
  await page.getByLabel("Keep a recovery copy in this tab").check();
  await expect(
    page.getByText("Could not save the tab recovery copy. Download your Markdown before leaving.")
  ).toBeVisible();
  await page.route("**/api/workspace/documents", (route) => route.abort(), { times: 1 });
  await page.getByRole("button", { name: "Create private document" }).click();
  await expect(
    page.getByText("Could not reach the API. Your editor content is still here.")
  ).toBeVisible();
  await expect(page.getByLabel(/^Markdown/)).toHaveValue("Do not lose this network failure draft");
});

test("owner isolation removes another identity copy before offering recovery", async ({ page }) => {
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "knowledge-os:private-draft:github:someone-else:new",
      JSON.stringify({ private: "OTHER-OWNER" })
    )
  );
  await page.goto("/workspace/documents/new");
  await expect
    .poll(() =>
      page.evaluate(() =>
        sessionStorage.getItem("knowledge-os:private-draft:github:someone-else:new")
      )
    )
    .toBeNull();
  await expect(page.getByRole("button", { name: "Restore recovery copy" })).toHaveCount(0);
});

test("logout clears recovery and in-memory draft in another open Workspace tab", async ({
  page,
  context,
}) => {
  await page.goto("/workspace/documents/new");
  await page.getByLabel(/^Markdown/).fill("Private cross-tab draft");
  await page.getByLabel("Keep a recovery copy in this tab").check();
  await expect
    .poll(() =>
      page.evaluate(() => sessionStorage.getItem("knowledge-os:private-draft:local:1:new"))
    )
    .toContain("Private cross-tab draft");
  const other = await context.newPage();
  await other.goto("/workspace");
  await other.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(
    await page.evaluate(() => sessionStorage.getItem("knowledge-os:private-draft:local:1:new"))
  ).toBeNull();
  await other.close();
});

test("logout clears a recovery copy after its tab navigates to a public page", async ({
  page,
  context,
}) => {
  await page.goto("/workspace/documents/new");
  await page.getByLabel(/^Markdown/).fill("Private draft on a public-route tab");
  await page.getByLabel("Keep a recovery copy in this tab").check();
  const key = "knowledge-os:private-draft:local:1:new";
  await expect
    .poll(() => page.evaluate((key) => sessionStorage.getItem(key), key))
    .toContain("Private draft on a public-route tab");
  await page.evaluate(() => sessionStorage.setItem("unrelated", "keep"));
  page.once("dialog", (dialog) => dialog.accept());
  await page.goto("/");
  expect(await page.evaluate((key) => sessionStorage.getItem(key), key)).toContain(
    "Private draft on a public-route tab"
  );
  const other = await context.newPage();
  await other.goto("/workspace");
  await other.getByRole("button", { name: "Sign out" }).click();
  await expect.poll(() => page.evaluate((key) => sessionStorage.getItem(key), key)).toBeNull();
  await expect(page).toHaveURL("http://127.0.0.1:13000/");
  expect(await page.evaluate(() => sessionStorage.getItem("unrelated"))).toBe("keep");
  await other.close();
});

test("editor waits for hydration before accepting text and publication settings", async ({
  page,
}) => {
  const created = await page.request.post("/api/workspace/documents", {
    data: {
      type: "KNOWLEDGE",
      title: "Hydration check",
      contentMarkdown: "Draft",
      knowledgeMaturity: "SEED",
    },
  });
  expect(created.ok()).toBeTruthy();
  const { id } = await created.json();
  expect(
    (
      await page.request.post(`/api/workspace/documents/${id}/review`, {
        data: { expectedRevisionNumber: 1 },
      })
    ).ok()
  ).toBeTruthy();
  let release!: () => void;
  const scripts = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/_next/**/*.js*", async (route) => {
    await scripts;
    await route.continue();
  });
  try {
    await page.goto(`/workspace/documents/${id}`, { waitUntil: "commit" });
    await expect(page.getByLabel(/^Title/)).toBeDisabled();
    await expect(page.getByLabel(/^Public slug/)).toBeDisabled();
  } finally {
    release();
  }
  await page.getByLabel(/^Public slug/).fill("hydrated-publication");
  await page.getByRole("button", { name: "Preview public page" }).click();
  await expect(page.getByRole("article", { name: "Public document preview" })).toBeVisible();
});
