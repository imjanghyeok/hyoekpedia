import { expect, test } from "@playwright/test";

const fixtureApi = "http://127.0.0.1:18081";
const visualProjectId = "00000000-0000-0000-0000-000000000101";

test.beforeEach(async ({ request }) => {
  await request.post(`${fixtureApi}/api/e2e/reset`);
});

test("owner creates, reviews visually, saves, and reloads the complete private scene", async ({
  browser,
}) => {
  const ownerContext = await browser.newContext();
  await ownerContext.addCookies([
    {
      name: "KNOWLEDGE_OS_SESSION",
      value: "e2e",
      url: "http://127.0.0.1:13000",
    },
  ]);
  const page = await ownerContext.newPage();

  await page.goto("/workspace/visual-explanations");
  await page.getByRole("link", { name: "Create visual explanation" }).click();
  const editor = page.getByRole("region", { name: "Create visual explanation" });
  await expect(editor.getByRole("heading", { name: "Create visual explanation" })).toBeVisible();
  await expect(
    editor.getByRole("application", { name: "Editable visual explanation scene" })
  ).toHaveAttribute("viewBox", "0 0 1080 1920");
  await page.screenshot({ path: "test-results/manual-visual-editor-starter.png", fullPage: true });

  await editor.getByLabel("Duration (milliseconds)").fill("7400");
  await editor.getByRole("button", { name: "Add shape" }).click();
  await editor.getByLabel("Content").fill("Private request boundary");
  await editor.getByLabel("x", { exact: true }).fill("540");
  await editor.getByLabel("y", { exact: true }).fill("650");
  await editor.getByLabel("width", { exact: true }).fill("260");
  await editor.getByLabel("height", { exact: true }).fill("140");
  await editor.getByLabel("layer", { exact: true }).fill("8");
  await editor.getByLabel("Lock element").check();
  await editor.getByLabel("Hide element").check();
  await editor.getByRole("button", { name: "Add scene" }).click();
  await editor.getByRole("button", { name: "Scene 1" }).click();

  await editor.getByRole("button", { name: "Create private project" }).click();
  await expect(page).toHaveURL(new RegExp(`/workspace/visual-explanations/${visualProjectId}$`));
  await page.reload();

  const reloadedEditor = page.getByRole("region", { name: "Edit visual explanation" });
  await reloadedEditor.getByRole("combobox", { name: "Selected element" }).selectOption("shape-1");
  await expect(reloadedEditor.getByLabel("Content")).toHaveValue("Private request boundary");
  await expect(reloadedEditor.getByLabel("x", { exact: true })).toHaveValue("540");
  await expect(reloadedEditor.getByLabel("y", { exact: true })).toHaveValue("650");
  await expect(reloadedEditor.getByLabel("width", { exact: true })).toHaveValue("260");
  await expect(reloadedEditor.getByLabel("height", { exact: true })).toHaveValue("140");
  await expect(reloadedEditor.getByLabel("layer", { exact: true })).toHaveValue("8");
  await expect(reloadedEditor.getByLabel("Lock element")).toBeChecked();
  await expect(reloadedEditor.getByLabel("Hide element")).toBeChecked();
  await expect(reloadedEditor.getByRole("button", { name: "Scene 2" })).toBeVisible();
  await expect(reloadedEditor.getByText("1080 × 1920 · 5 elements · 2 connectors")).toBeVisible();

  await ownerContext.close();
});

test("stale edits remain visible until the owner reloads the accepted server revision", async ({
  browser,
  request,
}) => {
  const create = await request.post(`${fixtureApi}/api/workspace/visual-projects`, {
    headers: { Cookie: "KNOWLEDGE_OS_SESSION=e2e" },
    data: {
      schemaVersion: 1,
      scenes: [
        {
          id: "scene-1",
          width: 1080,
          height: 1920,
          durationMillis: 5000,
          elements: [
            {
              id: "node-1",
              type: "SEMANTIC_NODE",
              content: "Accepted node",
              x: 80,
              y: 160,
              width: 240,
              height: 120,
              layer: 0,
              locked: false,
              hidden: false,
            },
          ],
          connections: [],
          animations: [],
        },
      ],
    },
  });
  expect(create.status()).toBe(201);

  const ownerContext = await browser.newContext();
  await ownerContext.addCookies([
    { name: "KNOWLEDGE_OS_SESSION", value: "e2e", url: "http://127.0.0.1:13000" },
  ]);
  const page = await ownerContext.newPage();
  await page.goto(`/workspace/visual-explanations/${visualProjectId}`);
  const editor = page.getByRole("region", { name: "Edit visual explanation" });
  await editor.getByLabel("Content").fill("Local unsaved node");
  await request.post(`${fixtureApi}/api/e2e/visual-projects/${visualProjectId}/force-stale`, {
    headers: { Cookie: "KNOWLEDGE_OS_SESSION=e2e" },
  });
  await editor.getByRole("button", { name: "Save revision" }).click();
  await expect(editor.getByRole("alert")).toContainText("local edits are preserved");
  await expect(editor.getByLabel("Content")).toHaveValue("Local unsaved node");
  await editor.getByRole("button", { name: "Reload server copy" }).click();
  await expect(editor.getByLabel("Content")).toHaveValue("Accepted node");
  await expect(editor.getByText("Private revision 2")).toBeVisible();

  await ownerContext.close();
});

test("fixtures reject invalid data, hide private JSON from anonymous or other owners, and show unavailable state", async ({
  browser,
  request,
}) => {
  const invalid = await request.post(`${fixtureApi}/api/workspace/visual-projects`, {
    headers: { Cookie: "KNOWLEDGE_OS_SESSION=e2e" },
    data: {
      schemaVersion: 1,
      scenes: [
        {
          id: "invalid",
          width: 999,
          height: 1920,
          durationMillis: 1,
          elements: [],
          connections: [],
          animations: [],
        },
      ],
    },
  });
  expect(invalid.status()).toBe(400);
  await expect(invalid.json()).resolves.toMatchObject({ code: "INVALID_STRUCTURE" });

  const create = await request.post(`${fixtureApi}/api/workspace/visual-projects`, {
    headers: { Cookie: "KNOWLEDGE_OS_SESSION=e2e" },
    data: {
      schemaVersion: 1,
      scenes: [
        {
          id: "private-scene",
          width: 1080,
          height: 1920,
          durationMillis: 1,
          elements: [
            {
              id: "secret",
              type: "TEXT",
              content: "PRIVATE-VISUAL-MARKER",
              x: 0,
              y: 0,
              width: 100,
              height: 40,
              layer: 0,
              locked: false,
              hidden: false,
            },
          ],
          connections: [],
          animations: [],
        },
      ],
    },
  });
  expect(create.status()).toBe(201);

  const anonymous = await request.get(
    `${fixtureApi}/api/workspace/visual-projects/${visualProjectId}`
  );
  expect(anonymous.status()).toBe(401);
  expect(await anonymous.text()).not.toContain("PRIVATE-VISUAL-MARKER");
  const nonOwner = await request.get(
    `${fixtureApi}/api/workspace/visual-projects/${visualProjectId}`,
    {
      headers: { Cookie: "KNOWLEDGE_OS_SESSION=e2e-other" },
    }
  );
  expect(nonOwner.status()).toBe(404);
  expect(await nonOwner.text()).not.toContain("PRIVATE-VISUAL-MARKER");

  const anonymousContext = await browser.newContext();
  const anonymousPage = await anonymousContext.newPage();
  await anonymousPage.goto(`/workspace/visual-explanations/${visualProjectId}`);
  await expect(anonymousPage).toHaveURL(/\/login\?error=session-expired$/);
  expect(await anonymousPage.content()).not.toContain("PRIVATE-VISUAL-MARKER");
  await anonymousContext.close();

  await request.post(`${fixtureApi}/api/e2e/visual-projects/unavailable`);
  const ownerContext = await browser.newContext();
  await ownerContext.addCookies([
    { name: "KNOWLEDGE_OS_SESSION", value: "e2e", url: "http://127.0.0.1:13000" },
  ]);
  const ownerPage = await ownerContext.newPage();
  await ownerPage.goto("/workspace/visual-explanations");
  await expect(
    ownerPage.getByText("Visual project data is unavailable.", { exact: true })
  ).toBeVisible();
  await ownerContext.close();
});
