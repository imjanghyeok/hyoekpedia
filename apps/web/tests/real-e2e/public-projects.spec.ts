import { expect, test } from "@playwright/test";
import { login } from "./owner-login";
test("project publication rejects a stale preview and keeps a withdrawn project private", async ({
  page,
  browser,
}) => {
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const write = async (method: string, url: string, data: object) => {
    const response = await page.request.fetch(url, { method, headers, data });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  const project = await write("POST", "/api/workspace/projects", {
    name: "Synthetic public project",
    slug: "synthetic-public-project",
    summary: "Fixture only, not an achievement",
    roleDescription: "Synthetic owner role",
    visibility: "PUBLIC",
    repositoryUrl: "https://github.com/synthetic/project",
  });
  await page.goto(`/workspace/projects/${project.id}/publication`);
  await page.getByRole("button", { name: "최신 공개 미리보기", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Synthetic public project", exact: true })
  ).toBeVisible();
  await page.getByRole("checkbox").check();
  await write("PUT", `/api/workspace/projects/${project.id}`, {
    name: project.name,
    slug: project.slug,
    summary: "Updated project introduction",
    roleDescription: project.roleDescription,
    repositoryUrl: project.repositoryUrl,
    visibility: "PUBLIC",
    expectedRevisionNumber: project.currentRevisionNumber,
  });
  await page.getByRole("button", { name: "확인한 프로젝트 발행", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("원본이 바뀌었습니다");
  await page.getByRole("button", { name: "최신 공개 미리보기", exact: true }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "확인한 프로젝트 발행", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("공개본을 발행");
  const anonymous = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    javaScriptEnabled: false,
    viewport: { width: 375, height: 812 },
  });
  try {
    const reader = await anonymous.newPage();
    await reader.goto("/projects/synthetic-public-project");
    await expect(
      reader.getByRole("heading", { name: "Synthetic public project", exact: true })
    ).toBeVisible();
    await expect(reader.getByRole("link", { name: "프로젝트 저장소 ↗" })).toHaveAttribute(
      "href",
      "https://github.com/synthetic/project"
    );
    await expect(reader.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /\/projects\/synthetic-public-project$/
    );
    expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    const edit = async (visibility: string) => {
      const current = await (
        await page.request.get(`/api/workspace/projects/${project.id}`)
      ).json();
      await write("PUT", `/api/workspace/projects/${project.id}`, {
        name: "Private working changed name",
        slug: current.slug,
        summary: current.summary,
        roleDescription: current.roleDescription,
        visibility,
        expectedRevisionNumber: current.currentRevisionNumber,
      });
    };
    await edit("PUBLIC");
    await reader.reload();
    await expect(
      reader.getByRole("heading", { name: "Synthetic public project", exact: true })
    ).toBeVisible();
    await expect(reader.getByText("Private working changed name")).toHaveCount(0);
    await edit("PRIVATE");
    await edit("PUBLIC");
    expect(
      (await anonymous.request.get("/api/public/projects/synthetic-public-project")).status()
    ).toBe(404);
    await reader.reload();
    await expect(reader.getByText("Private working changed name")).toHaveCount(0);
    await expect(reader.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.getByRole("button", { name: "최신 공개 미리보기", exact: true }).click();
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "확인한 프로젝트 발행", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("공개본을 발행");
    await reader.goto("/projects");
    await expect(
      reader.getByRole("link", { name: "Private working changed name", exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "프로젝트 공개 취소", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("공개를 취소");
    expect(
      (await anonymous.request.get("/api/public/projects/synthetic-public-project")).status()
    ).toBe(404);
  } finally {
    await anonymous.close();
  }
});
