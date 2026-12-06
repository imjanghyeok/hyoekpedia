import { expect, test } from "@playwright/test";
import { login } from "./owner-login";
test("the published showcase and repository link work on desktop and mobile", async ({
  page,
  browser,
}) => {
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const write = async (method: string, path: string, data: object) => {
    const r = await page.request.fetch(path, { method, headers, data });
    expect(r.ok(), await r.text()).toBeTruthy();
    return r.json();
  };
  const p = await write("POST", "/api/workspace/projects", {
    name: "Showcase service",
    slug: "showcase-e2e",
    summary: "Service",
    roleDescription: "Developer",
    visibility: "PUBLIC",
  });
  const base = `/api/workspace/projects/${p.id}`;
  const working = await (await page.request.get(base)).json();
  const content = {
    category: "Web",
    period: "2026",
    intro: "A service and my contribution",
    description: "What the service provides",
    team: "Solo",
    role: "Developer",
    process: "Build and verify",
    technologyUses: [{ name: "Java", usage: "Public API" }],
    contributions: ["Snapshot publication"],
    learning: "Publication boundaries",
    links: [{ label: "Repository", url: "https://github.com/example/project" }],
    startedYear: 2026,
    startedMonth: null,
    sortOrder: 0,
    image: "moyeo-logo.png",
    caption: "Service logo",
    imageSource: "https://github.com/example/project",
    coverText: null,
    icon: true,
  };
  await write("PUT", `${base}/showcase`, {
    content,
    expectedRevisionNumber: working.currentRevisionNumber,
  });
  const preview = await (await page.request.get(`${base}/publication-preview`)).json();
  await write("POST", `${base}/publish`, {
    expectedRevisionNumber: preview.expectedRevisionNumber,
    fingerprint: preview.fingerprint,
    ownerAttestsPublic: true,
  });
  const ctx = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    javaScriptEnabled: false,
  });
  const reader = await ctx.newPage();
  try {
    for (const width of [1280, 390]) {
      await reader.setViewportSize({ width, height: 900 });
      await reader.goto("/projects");
      await reader.getByRole("link", { name: "Showcase service", exact: true }).click();
      await expect(
        reader.getByRole("heading", { name: "Showcase service", exact: true })
      ).toBeVisible();
      await expect(reader.getByRole("heading", { name: "배운 점", exact: true })).toBeVisible();
      await expect(reader.getByRole("link", { name: "Repository ↗", exact: true })).toHaveAttribute(
        "href",
        content.links[0].url
      );
      expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true
      );
      const img = reader.locator("article img");
      await expect(img).toBeVisible();
      expect(await img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    }
    const latest = await (await page.request.get(base)).json();
    await write("POST", `${base}/unpublish`, {
      expectedRevisionNumber: latest.currentRevisionNumber,
    });
    expect((await reader.request.get("/projects/showcase-e2e/cover")).status()).toBe(404);
  } finally {
    await ctx.close();
  }
});
