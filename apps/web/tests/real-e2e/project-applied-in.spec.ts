import { expandWritingSettings } from "./owner-login";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";
test("owner links Knowledge explicitly and public project uses canonical links and links back to the project", async ({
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
    name: "Synthetic applied hub",
    slug: "synthetic-applied-hub",
    summary: "Fixture only",
    roleDescription: "Synthetic owner",
    visibility: "PUBLIC",
  });
  const document = await write("POST", "/api/workspace/documents", {
    type: "KNOWLEDGE",
    title: "Synthetic applied concept",
    contentMarkdown: "General concept fixture.",
    knowledgeMaturity: "SEED",
  });
  const docUrl = `/api/workspace/documents/${document.id}`;
  await write("POST", `${docUrl}/publish`, {
    expectedRevisionNumber: 1,
    slug: "synthetic-applied-concept",
    visibility: "PUBLIC",
  });
  await page.goto(`/workspace/projects/${project.id}/knowledge`);
  await expandWritingSettings(page);
  await page.getByLabel("지식 검색어").fill("Synthetic applied concept");
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "지식 찾기", exact: true }).click();
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "연결 Synthetic applied concept", exact: true }).click();
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "프로젝트 지식 저장", exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByRole("status")).toContainText("프로젝트 지식 연결을 저장");
  await page.reload();
  await expandWritingSettings(page);
  await expect(page.getByRole("heading", { name: "선택한 지식 (1/50)" })).toBeVisible();
  const preview = await (
    await page.request.get(`/api/workspace/projects/${project.id}/publication-preview`)
  ).json();
  await write("POST", `/api/workspace/projects/${project.id}/publish`, {
    expectedRevisionNumber: preview.expectedRevisionNumber,
    fingerprint: preview.fingerprint,
    ownerAttestsPublic: true,
  });
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 375, height: 812 },
  });
  const reader = await context.newPage();
  await reader.goto("/projects/synthetic-applied-hub");
  await expect(reader.getByRole("heading", { name: "적용한 지식", exact: true })).toBeVisible();
  await reader.getByRole("link", { name: "Synthetic applied concept", exact: true }).click();
  await expect(reader).toHaveURL(/\/knowledge\/synthetic-applied-concept$/);
  await expect(
    reader.getByRole("heading", { name: "Synthetic applied concept", exact: true })
  ).toBeVisible();
  const appliedIn = reader.getByRole("region", { name: "이 지식을 적용한 프로젝트" });
  await expect(appliedIn).toContainText("연결 자체가 성과 검증을 뜻하지 않습니다");
  await appliedIn.getByRole("link", { name: "Synthetic applied hub", exact: true }).click();
  await expect(reader).toHaveURL(/\/projects\/synthetic-applied-hub$/);
  const reverse = await reader.request.get(
    "/api/public/documents/synthetic-applied-concept/projects"
  );
  expect((await reverse.json()).map((p: { slug: string }) => p.slug)).toContain(
    "synthetic-applied-hub"
  );
  await page
    .getByRole("button", { name: "연결 해제 Synthetic applied concept", exact: true })
    .click();
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "프로젝트 지식 저장", exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByRole("status")).toContainText("충돌");
  await expandWritingSettings(page);
  await expect(page.getByRole("heading", { name: "선택한 지식 (0/50)" })).toBeVisible();
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "최신 저장 상태 확인", exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByRole("status")).toContainText("현재 선택은 유지");
  await expandWritingSettings(page);
  await page.getByRole("button", { name: "프로젝트 지식 저장", exact: true }).click();
  await expandWritingSettings(page);
  await expect(page.getByRole("status")).toContainText("프로젝트 지식 연결을 저장");
  expect(
    await (
      await reader.request.get("/api/public/documents/synthetic-applied-concept/projects")
    ).json()
  ).toEqual([]);
  await reader.goto("/projects/synthetic-applied-hub");
  await expect(reader.getByRole("heading", { name: "적용한 지식", exact: true })).toHaveCount(0);
  await context.close();
});
