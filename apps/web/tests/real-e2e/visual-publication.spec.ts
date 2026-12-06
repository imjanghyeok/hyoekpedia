import { openVisualDetails } from "./visual-authoring";
import { expandWritingSettings } from "./owner-login";
import { expect, test, type Download } from "@playwright/test";
import { login } from "./owner-login";
import { createStarterProject } from "../../src/app/workspace/visual-explanations/visual-project-types";

async function downloadBytes(download: Download) {
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

test("owner reviews and publishes safe visuals, pins document versions, revokes every old output and permits public republication", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const payload = createStarterProject();
  payload.scenes[0].elements.push({
    id: "PRIVATE-shape-id",
    type: "SHAPE",
    content: "도형 첫 설명 & <script>",
    x: 80,
    y: 700,
    width: 800,
    height: 180,
    layer: 5,
    locked: false,
    hidden: false,
  });
  const created = await page.request.post("/api/workspace/visual-projects", {
    headers,
    data: payload,
  });
  expect(created.status()).toBe(201);
  const project = await created.json();
  const base = `/api/workspace/visual-projects/${project.id}/publication`;
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`/workspace/visual-explanations/${project.id}`);
  await openVisualDetails(page);
  const panel = page.getByRole("region", { name: "시각화 검토와 공개" });
  await panel.getByLabel("공개 시각화 제목").fill("Synthetic reviewed visual");
  await panel.getByLabel("그림 전체 요약").fill("Synthetic visual summary");
  await panel.getByLabel("시각화 공개 주소").fill("synthetic-reviewed-visual");
  await panel.getByLabel("장면 1 캡션", { exact: true }).fill("First approved caption");
  await panel
    .getByRole("textbox", { name: "장면 1 텍스트 설명", exact: true })
    .fill("First transcript explains Browser to DNS to Server in order.");
  await panel.getByRole("button", { name: "저장본으로 공개 검토본 만들기" }).click();
  const preview = panel.getByRole("region", { name: "발행 전 검토본" });
  await expect(preview.getByRole("checkbox")).toBeEnabled();
  await panel.getByLabel("장면 1 캡션", { exact: true }).fill("First reviewed caption");
  await expect(preview).toHaveCount(0);
  await panel.getByRole("button", { name: "저장본으로 공개 검토본 만들기" }).click();
  await expect(preview.getByRole("checkbox")).toBeEnabled();
  const reviewImage = await preview.getByRole("img").getAttribute("src");
  const reviewedSvg = await (await page.request.get(reviewImage!)).body();
  expect(reviewedSvg.toString()).toContain("도형 첫 설명 &amp; &lt;script&gt;");
  expect(reviewedSvg.toString()).not.toContain("PRIVATE-shape-id");
  await preview.getByRole("checkbox").check();
  await preview.getByRole("button", { name: "검토한 시각화 발행" }).click();
  await expect(panel.getByText("검토한 snapshot을 명시적으로 발행했습니다.")).toBeVisible();
  const initialState = await (await page.request.get(base)).json();
  const firstSnapshot = initialState.currentSnapshot.snapshotId as string;
  const anonymous = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    viewport: { width: 375, height: 812 },
    javaScriptEnabled: false,
  });
  try {
    const reader = await anonymous.newPage();
    await reader.goto("/visuals");
    const thumbnail = reader.getByRole("link", {
      name: "Synthetic reviewed visual 그림 보기",
      exact: true,
    });
    await expect(thumbnail).toBeVisible();
    const safeVisual = await (
      await anonymous.request.get("/api/public/visuals/synthetic-reviewed-visual")
    ).json();
    const thumbnailBox = await thumbnail.boundingBox();
    expect(
      Math.abs(
        thumbnailBox!.height / thumbnailBox!.width -
          (safeVisual.scenes[0].contentHeight ?? 1920) / 1080
      )
    ).toBeLessThan(0.01);
    await thumbnail.click();
    await expect(reader).toHaveURL("/visuals/synthetic-reviewed-visual");
    await expect(reader.getByRole("heading", { name: "Synthetic reviewed visual" })).toBeVisible();
    await reader.getByText("글로 읽기", { exact: true }).first().click();
    await expect(
      reader.getByText("First transcript explains Browser to DNS to Server in order.", {
        exact: true,
      })
    ).toBeVisible();
    const publicData = await (
      await anonymous.request.get("/api/public/visuals/synthetic-reviewed-visual")
    ).json();
    const firstImage = publicData.scenes[0].imageUrl;
    expect(await (await anonymous.request.get(firstImage)).body()).toEqual(reviewedSvg);
    expect(JSON.stringify(publicData)).not.toContain(project.id);
    const interactive = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
    try {
      const downloadPage = await interactive.newPage();
      await downloadPage.goto("/visuals/synthetic-reviewed-visual");
      const svgEvent = downloadPage.waitForEvent("download");
      await downloadPage.getByText("↓ 다운로드", { exact: true }).click();
      await downloadPage.getByRole("button", { name: "SVG 다운로드" }).click();
      expect(await downloadBytes(await svgEvent)).toEqual(reviewedSvg);
      const pngEvent = downloadPage.waitForEvent("download");
      await downloadPage.getByRole("button", { name: "PNG 다운로드" }).click();
      const png = await downloadBytes(await pngEvent);
      expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      expect(png.readUInt32BE(16)).toBe(1080);
      expect(png.readUInt32BE(20)).toBe(1920);
    } finally {
      await interactive.close();
    }

    await reader.screenshot({
      path: "test-results/public-visual-mobile.png",
      fullPage: true,
    });
    expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    const docResponse = await page.request.post("/api/workspace/documents", {
      headers,
      data: {
        type: "KNOWLEDGE",
        title: "Synthetic visual knowledge",
        contentMarkdown: "Saved knowledge prose",
        knowledgeMaturity: "SEED",
      },
    });
    expect(docResponse.status()).toBe(201);
    const document = await docResponse.json();
    await page.goto(`/workspace/documents/${document.id}`);
    const pins = page.getByRole("region", { name: "Document visuals" });
    await expandWritingSettings(page);
    await page.getByLabel(/^(?:Markdown|본문)/).fill("Unsaved visual pin draft");
    await pins
      .getByRole("button", {
        name: `Add Visual Synthetic reviewed visual ${firstSnapshot.slice(0, 8)}`,
        exact: true,
      })
      .click();
    await pins.getByRole("button", { name: "Save Visual links", exact: true }).click();
    await expect(pins.getByText(/Visual links saved/)).toBeVisible();
    await expandWritingSettings(page);
    await expect(page.getByLabel(/^(?:Markdown|본문)/)).toHaveValue("Unsaved visual pin draft");
    expect(
      (
        await page.request.post(`/api/workspace/documents/${document.id}/review`, {
          headers,
          data: { expectedRevisionNumber: 2 },
        })
      ).status()
    ).toBe(200);
    expect(
      (
        await page.request.post(`/api/workspace/documents/${document.id}/publish`, {
          headers,
          data: {
            expectedRevisionNumber: 3,
            slug: "synthetic-visual-knowledge",
            visibility: "PUBLIC",
          },
        })
      ).status()
    ).toBe(200);
    await reader.goto("/knowledge/synthetic-visual-knowledge");
    const embedded = reader.getByRole("region", {
      name: "시각 설명",
      exact: true,
    });
    await expect(embedded.getByRole("img")).toHaveAttribute("src", firstImage);
    payload.scenes[0].elements.at(-1)!.content = "도형 두 번째 설명";
    expect(
      (
        await page.request.put(`/api/workspace/visual-projects/${project.id}`, {
          headers,
          data: {
            expectedRevisionNumber: 1,
            ...payload,
            changeReason: "Synthetic new visual revision",
          },
        })
      ).status()
    ).toBe(200);
    // Leave the deliberately unsaved text only after explicitly acknowledging the existing navigation guard.
    page.once("dialog", (dialog) => dialog.accept());
    await page.goto(`/workspace/visual-explanations/${project.id}`);
    await openVisualDetails(page);
    await panel.getByLabel("공개 시각화 제목").fill("Synthetic updated visual");
    await panel.getByLabel("그림 전체 요약").fill("Second summary");
    await panel.getByLabel("장면 1 캡션", { exact: true }).fill("Second caption");
    await panel
      .getByRole("textbox", { name: "장면 1 텍스트 설명", exact: true })
      .fill("Second transcript");
    await panel.getByRole("button", { name: "저장본으로 공개 검토본 만들기" }).click();
    await expect(preview.getByRole("checkbox")).toBeEnabled();
    await preview.getByRole("checkbox").check();
    await preview.getByRole("button", { name: "검토한 시각화 발행" }).click();
    await expect(panel.getByText("검토한 snapshot을 명시적으로 발행했습니다.")).toBeVisible();
    await reader.goto("/knowledge/synthetic-visual-knowledge");
    await expect(embedded.getByRole("img")).toHaveAttribute("src", firstImage);
    await expect(embedded).toContainText("First transcript");
    await expect(embedded).not.toContainText("Second transcript");
    page.once("dialog", (dialog) => dialog.accept());
    await panel.getByRole("button", { name: "시각화 전체 공개 철회" }).click();
    await expect(panel.getByText(/모든 공개 snapshot과 문서 삽입을 철회/)).toBeVisible();
    expect((await anonymous.request.get(firstImage)).status()).toBe(404);
    await reader.goto("/knowledge/synthetic-visual-knowledge");
    await expect(embedded).toHaveCount(0);
    await expect(reader.getByText("Saved knowledge prose", { exact: true })).toBeVisible();
    await expect(panel.getByLabel("시각화 공개 범위")).toHaveCount(0);
    await panel.getByRole("button", { name: "저장본으로 공개 검토본 만들기" }).click();
    await expect(preview.getByRole("checkbox")).toBeEnabled();
    await preview.getByRole("checkbox").check();
    await preview.getByRole("button", { name: "검토한 시각화 발행" }).click();
    await expect(panel.getByText("검토한 snapshot을 명시적으로 발행했습니다.")).toBeVisible();
    await reader.goto("/visuals/synthetic-reviewed-visual");
    await reader.getByText("글로 읽기", { exact: true }).first().click();
    await expect(reader.getByText("Second transcript", { exact: true })).toBeVisible();
    expect(
      JSON.stringify(await (await anonymous.request.get("/api/public/visuals")).json())
    ).toContain("synthetic-reviewed-visual");
    expect((await anonymous.request.get(firstImage)).status()).toBe(404);
    expect(
      JSON.stringify(
        await (await page.request.get("/api/workspace/visual-publications/candidates")).json()
      )
    ).toContain("synthetic-reviewed-visual");
  } finally {
    await anonymous.close();
  }
});
