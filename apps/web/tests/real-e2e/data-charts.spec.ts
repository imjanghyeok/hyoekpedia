import { mkdir, writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";
import {
  chartNames,
  chartStarter,
  type ChartKind,
} from "../../src/components/visual-motion/chart-types";
test("owner writes chart values, retains incomplete inputs across selection and saves the actual calculated data", async ({
  page,
}) => {
  test.setTimeout(90000);
  await login(page);
  await page.goto("/workspace/visual-explanations/new");
  await page.getByRole("tab", { name: "그래프", exact: true }).click();
  await page.getByRole("combobox", { name: "그래프 종류", exact: true }).selectOption("WATERFALL");
  await page.getByRole("button", { name: "데이터 그래프 추가", exact: true }).click();
  const values = page.getByLabel("행 1 값", { exact: true });
  await values.fill("미완성");
  await expect(page.getByRole("button", { name: "그림 저장", exact: true })).toBeDisabled();
  const selector = page.getByRole("combobox", { name: "편집할 그래프", exact: true });
  const id = await selector.inputValue();
  await selector.selectOption("");
  await expect(page.getByRole("button", { name: "그림 저장", exact: true })).toBeDisabled();
  await selector.selectOption(id);
  await expect(values).toHaveValue("미완성");
  await values.fill("-3");
  await page.getByLabel("그래프 제목", { exact: true }).fill("합성 증감 그래프");
  await expect(
    page.getByRole("button", { name: "데이터 그래프: 합성 증감 그래프", exact: true })
  ).toHaveAttribute("data-chart-image-ready", "true");
  await page.getByLabel("그래프 잠금", { exact: true }).check();
  await expect(values).toBeDisabled();
  await page.getByLabel("그래프 잠금", { exact: true }).uncheck();
  await page.getByRole("button", { name: "그림 저장", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/visual-explanations\/[a-f0-9-]+$/);
  await page.reload();
  await page.getByRole("tab", { name: "그래프", exact: true }).click();
  await page.getByRole("combobox", { name: "편집할 그래프", exact: true }).selectOption(id);
  await expect(values).toHaveValue("-3");
  await values.fill("-");
  await expect(page.getByRole("button", { name: "변경 저장", exact: true })).toBeDisabled();
  let declined = false;
  page.once("dialog", async (dialog) => {
    declined = true;
    await dialog.dismiss();
  });
  await page.getByRole("link", { name: "← 내 그림", exact: true }).click();
  expect(declined).toBe(true);
  await expect(values).toHaveValue("-");
  await values.fill("-3");
  await page.getByLabel("그래프 제목", { exact: true }).focus();
  const projectId = page.url().split("/").at(-1);
  const stored = await (
    await page.request.get(`/api/workspace/visual-projects/${projectId}`)
  ).json();
  expect(stored.scenes[0].charts[0].rows[0].values).toEqual([-3]);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const preview = await page.request.post("/api/workspace/visual-chart-preview", {
    headers: { [owner.csrfHeaderName]: owner.csrfToken },
    data: stored.scenes[0].charts[0],
  });
  expect(preview.status()).toBe(200);
  expect((await preview.json()).plot.calculation).toContain("5.00000");
});
test("all sixteen approved chart kinds retain data, static output, range comparison, no-JS tables, pins and revocation", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const kinds = Object.keys(chartNames) as ChartKind[];
  const scenes = kinds.map((kind) => ({
    id: `PRIVATE_SCENE_${kind}`,
    width: 1080,
    height: 1920,
    durationMillis: 4000,
    elements: [],
    connections: [],
    animations: [],
    charts: [chartStarter(kind, `PRIVATE_CHART_${kind}`)],
  }));
  const create = await page.request.post("/api/workspace/visual-projects", {
    headers,
    data: { schemaVersion: 1, scenes },
  });
  expect(create.status()).toBe(201);
  const project = await create.json();
  for (let i = 0; i < kinds.length; i++) {
    const response = await page.request.get(
      `/api/workspace/visual-projects/${project.id}/revisions/1/scenes/${i}/export.svg`
    );
    expect(response.status(), kinds[i]).toBe(200);
    const svg = await response.text();
    expect(svg).toContain("<svg");
    expect(svg).not.toContain("PRIVATE_");
  }
  const base = `/api/workspace/visual-projects/${project.id}/publication`;
  const readerContext = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    viewport: { width: 375, height: 812 },
  });
  const staticContext = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    javaScriptEnabled: false,
  });
  const oldImages: string[] = [];
  try {
    for (let batch = 0; batch < 2; batch++) {
      const slug = "synthetic-data-charts";
      const review = await page.request.post(base + "/review", {
        headers,
        data: {
          expectedProjectRevisionNumber: 1,
          revisionNumber: 1,
          title: "합성 데이터 그래프",
          summary: "격리된 통합 검증",
          slug,
          visibility: "PUBLIC",
          scenes: kinds.slice(batch * 8, batch * 8 + 8).map((kind, index) => ({
            sceneIndex: batch * 8 + index,
            caption: chartNames[kind],
            transcript: "승인한 표에서 계산한 그래프",
          })),
        },
      });
      expect(review.status()).toBe(200);
      const reviewed = await review.json();
      const publish = await page.request.post(base + "/publish", {
        headers,
        data: { reviewId: reviewed.reviewId, expectedPublicationRevisionNumber: batch },
      });
      expect(publish.status()).toBe(200);
      const snapshot = (await publish.json()).currentSnapshot?.snapshotId;
      const reader = await readerContext.newPage();
      await reader.goto("/visuals/" + slug);
      const dto = await (await reader.request.get("/api/public/visuals/" + slug)).json();
      expect(JSON.stringify(dto)).not.toContain("PRIVATE_");
      expect(dto.scenes).toHaveLength(8);
      for (let i = 0; i < 8; i++) {
        expect(dto.scenes[i].plots[0].kind).toBe(kinds[batch * 8 + i]);
        expect(dto.scenes[i].plots[0].rows).toEqual(scenes[batch * 8 + i].charts[0].rows);
        oldImages.push(dto.scenes[i].imageUrl);
      }
      const first = kinds[batch * 8];
      const panel = reader
        .locator("details")
        .filter({
          has: reader.locator("summary", { hasText: chartNames[first] + " · 데이터와 계산" }),
        })
        .first();
      await panel.locator("summary").first().click();
      await expect(panel.getByRole("table")).toBeVisible();
      const compare = panel.getByRole("checkbox").first();
      await compare.check();
      await expect(panel.getByRole("status")).toContainText(dto.scenes[0].plots[0].rows[0].label);
      await panel.getByLabel("시작 행", { exact: true }).fill("2");
      await expect(panel.getByRole("row")).toHaveCount(dto.scenes[0].plots[0].rows.length);
      expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true
      );
      const staticReader = await staticContext.newPage();
      await staticReader.goto("/visuals/" + slug);
      const staticPanel = staticReader
        .locator("details")
        .filter({
          has: staticReader.locator("summary", { hasText: chartNames[first] + " · 데이터와 계산" }),
        })
        .first();
      await staticPanel.locator("summary").first().click();
      await expect(staticPanel.getByRole("table")).toBeVisible();
      await expect(staticPanel.getByRole("checkbox")).toHaveCount(0);
      await expect(staticReader.getByRole("button", { name: /^그래프 값:/ })).toHaveCount(0);
      expect((await staticReader.request.get(dto.scenes[0].imageUrl)).status()).toBe(200);
      if (batch === 0) {
        const createdDoc = await page.request.post("/api/workspace/documents", {
          headers,
          data: {
            type: "KNOWLEDGE",
            title: "합성 그래프 문서",
            contentMarkdown: "본문",
            knowledgeMaturity: "SEED",
          },
        });
        const doc = await createdDoc.json();
        const snap =
          snapshot ?? (await (await page.request.get(base)).json()).currentSnapshot.snapshotId;
        expect(
          (
            await page.request.put(`/api/workspace/documents/${doc.id}/visuals`, {
              headers,
              data: { expectedRevisionNumber: 1, snapshotIds: [snap] },
            })
          ).status()
        ).toBe(200);
        expect(
          (
            await page.request.post(`/api/workspace/documents/${doc.id}/review`, {
              headers,
              data: { expectedRevisionNumber: 2 },
            })
          ).status()
        ).toBe(200);
        expect(
          (
            await page.request.post(`/api/workspace/documents/${doc.id}/publish`, {
              headers,
              data: {
                expectedRevisionNumber: 3,
                slug: "synthetic-chart-document",
                visibility: "PUBLIC",
              },
            })
          ).status()
        ).toBe(200);
        const pinned = await (
          await reader.request.get("/api/public/documents/synthetic-chart-document/visuals")
        ).json();
        expect(JSON.stringify(pinned)).toContain('"plots"');
      }
      await reader.close();
      await staticReader.close();
    }
    const gallery = await readerContext.newPage();
    await gallery.goto("/visuals/synthetic-data-charts");
    const png = await gallery.evaluate(async (urls) => {
      const canvas = document.createElement("canvas");
      canvas.width = 3200;
      canvas.height = 2240;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#0b1220";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < urls.length; i++) {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Approved SVG failed to decode"));
          img.src = urls[i];
        });
        ctx.drawImage(img, 0, 180, 1080, 700, (i % 4) * 800, Math.floor(i / 4) * 560, 800, 519);
      }
      return canvas.toDataURL("image/png");
    }, oldImages);
    const bytes = Buffer.from(png.split(",")[1], "base64");
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    await mkdir("test-results", { recursive: true });
    await writeFile("test-results/data-chart-gallery.png", bytes);
    await gallery.close();
    expect(
      (
        await page.request.post(base + "/unpublish", {
          headers,
          data: { expectedPublicationRevisionNumber: 2 },
        })
      ).status()
    ).toBe(200);
    for (const url of oldImages) expect((await readerContext.request.get(url)).status()).toBe(404);
    expect(
      await (
        await readerContext.request.get("/api/public/documents/synthetic-chart-document/visuals")
      ).json()
    ).toEqual([]);
  } finally {
    await readerContext.close();
    await staticContext.close();
  }
});
