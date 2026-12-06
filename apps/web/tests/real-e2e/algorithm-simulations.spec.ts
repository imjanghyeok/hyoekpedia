import { mkdir, writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";
import {
  simulationNames,
  simulationStarter,
  type SimulationKind,
} from "../../src/components/visual-motion/simulation-types";
test("owner edits actual inputs, preserves incomplete text across selection, locks and reloads the stored algorithm", async ({
  page,
}) => {
  test.setTimeout(90000);
  await login(page);
  await page.goto("/workspace/visual-explanations/new");
  await page.getByRole("tab", { name: "실험", exact: true }).click();
  await page.getByRole("button", { name: "알고리즘 추가", exact: true }).click();
  const values = page.getByLabel("숫자 목록 (최대 16개)", { exact: true });
  await values.fill("-");
  await expect(page.getByRole("button", { name: "그림 저장", exact: true })).toBeDisabled();
  const selector = page.getByRole("combobox", { name: "편집할 알고리즘", exact: true }),
    id = await selector.inputValue();
  await selector.selectOption("");
  await expect(page.getByRole("button", { name: "그림 저장", exact: true })).toBeDisabled();
  await selector.selectOption(id);
  await expect(values).toHaveValue("-");
  await values.fill("9, 1, 1, -2");
  await page.getByLabel("알고리즘 제목", { exact: true }).fill("합성 정렬 실험");
  await expect(
    page.getByRole("button", { name: "알고리즘: 합성 정렬 실험", exact: true })
  ).toHaveAttribute("data-simulation-image-ready", "true");
  await page.getByLabel("알고리즘 잠금", { exact: true }).check();
  await expect(values).toBeDisabled();
  await page.getByLabel("알고리즘 잠금", { exact: true }).uncheck();
  await page.getByRole("button", { name: "그림 저장", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/visual-explanations\/[a-f0-9-]+$/);
  await page.reload();
  await page.getByRole("tab", { name: "실험", exact: true }).click();
  await page.getByRole("combobox", { name: "편집할 알고리즘", exact: true }).selectOption(id);
  await expect(values).toHaveValue("9, 1, 1, -2");
  const project = await (
    await page.request.get("/api/workspace/visual-projects/" + page.url().split("/").at(-1))
  ).json();
  expect(project.scenes[0].simulations[0].input.values).toEqual([9, 1, 1, -2]);
  await values.fill("-");
  let declined = false;
  page.once("dialog", async (dialog) => {
    declined = true;
    await dialog.dismiss();
  });
  await page.getByRole("link", { name: "← 내 그림", exact: true }).click();
  expect(declined).toBe(true);
  await expect(values).toHaveValue("-");
});
test("all eight approved algorithms decode actual images, replay steps, compute reader input, survive no-JS and revoke", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json(),
    headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const kinds = (Object.keys(simulationNames) as SimulationKind[]).filter((kind) =>
    [
      "SORT",
      "BINARY_SEARCH",
      "BFS",
      "DFS",
      "DIJKSTRA",
      "HASH_TABLE",
      "LRU",
      "CONSISTENT_HASHING",
    ].includes(kind)
  );
  const scenes = kinds.map((kind) => ({
    id: "PRIVATE_SCENE_" + kind,
    width: 1080,
    height: 1920,
    durationMillis: 4000,
    elements: [],
    connections: [],
    animations: [],
    simulations: [
      simulationStarter(kind, "PRIVATE_SIM_" + kind),
      { ...simulationStarter(kind, "SECRET_" + kind), hidden: true, title: "SECRET_TITLE" },
    ],
  }));
  const created = await page.request.post("/api/workspace/visual-projects", {
    headers,
    data: { schemaVersion: 1, scenes },
  });
  expect(created.status()).toBe(201);
  const project = await created.json(),
    base = "/api/workspace/visual-projects/" + project.id + "/publication",
    slug = "synthetic-algorithm-simulations";
  const reviewed = await page.request.post(base + "/review", {
    headers,
    data: {
      expectedProjectRevisionNumber: 1,
      revisionNumber: 1,
      title: "합성 알고리즘 검증",
      summary: "격리된 실제 계산 검증",
      slug,
      visibility: "PUBLIC",
      scenes: kinds.map((kind, sceneIndex) => ({
        sceneIndex,
        caption: simulationNames[kind],
        transcript: "합성 입력의 단계와 결과",
      })),
    },
  });
  expect(reviewed.status()).toBe(200);
  const review = await reviewed.json();
  const publish = await page.request.post(base + "/publish", {
    headers,
    data: { reviewId: review.reviewId, expectedPublicationRevisionNumber: 0 },
  });
  expect(publish.status()).toBe(200);
  const context = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    viewport: { width: 375, height: 812 },
  });
  const noJs = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    javaScriptEnabled: false,
  });
  try {
    const reader = await context.newPage();
    await reader.goto("/visuals/" + slug);
    const dto = await (await reader.request.get("/api/public/visuals/" + slug)).json();
    expect(dto.scenes).toHaveLength(8);
    expect(JSON.stringify(dto)).not.toContain("PRIVATE_");
    expect(JSON.stringify(dto)).not.toContain("SECRET");
    for (let index = 0; index < 8; index++) {
      expect(dto.scenes[index].simulations).toHaveLength(1);
      expect(dto.scenes[index].simulations[0].trace.kind).toBe(kinds[index]);
      const url = dto.scenes[index].imageUrl.replace(/\/export\.svg$/, "/simulations/0/run");
      const run = await reader.request.post(url, { data: scenes[index].simulations[0].input });
      expect(run.status()).toBe(200);
      expect(await run.json()).toEqual(dto.scenes[index].simulations[0].trace);
    }
    const experiment = reader.getByRole("region", { name: "삽입 정렬 실험", exact: true });
    await experiment.getByRole("button", { name: "이전 단계", exact: true }).click();
    await expect(reader.getByTestId("simulation-overlay").first()).toBeVisible();
    await experiment.locator("summary", { hasText: "입력 바꿔 실험하기" }).click();
    await experiment.getByLabel("숫자 목록 (최대 16개)", { exact: true }).fill("9, 1, 1, -2");
    await experiment.getByRole("button", { name: "새 입력 계산", exact: true }).click();
    await expect(experiment.locator("output")).toHaveText(/^1 \/ /);
    await experiment.getByLabel("알고리즘 단계", { exact: true }).focus();
    await experiment.getByLabel("알고리즘 단계", { exact: true }).press("End");
    await experiment.locator("summary", { hasText: "모형·입력·계산 과정" }).click();
    await expect(experiment.locator("pre").last()).toContainText("-2");
    const immutable = await (await reader.request.get("/api/public/visuals/" + slug)).json();
    expect(immutable.scenes[0].simulations[0].trace.input.values).toEqual([4, 2, 2, -1]);
    expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    await reader.emulateMedia({ reducedMotion: "reduce" });
    await expect(
      experiment.getByRole("button", { name: "알고리즘 재생", exact: true })
    ).toBeDisabled();
    const staticReader = await noJs.newPage();
    await staticReader.goto("/visuals/" + slug);
    const staticExperiment = staticReader.getByRole("region", {
      name: "삽입 정렬 실험",
      exact: true,
    });
    await staticExperiment.locator("summary", { hasText: "모형·입력·계산 과정" }).click();
    await expect(staticExperiment).toContainText("simulation-v1");
    await expect(staticExperiment.getByRole("button")).toHaveCount(0);
    const png = await reader.evaluate(
      async (urls: string[]) => {
        const canvas = document.createElement("canvas");
        canvas.width = 2400;
        canvas.height = 1400;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#0b1220";
        ctx.fillRect(0, 0, 2400, 1400);
        for (let i = 0; i < urls.length; i++) {
          const image = new Image();
          await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () => reject(new Error("SVG decode failed"));
            image.src = urls[i];
          });
          ctx.drawImage(image, 0, 140, 1080, 690, (i % 4) * 600, Math.floor(i / 4) * 700, 600, 383);
        }
        return canvas.toDataURL("image/png");
      },
      dto.scenes.map((scene: { imageUrl: string }) => scene.imageUrl)
    );
    const bytes = Buffer.from(png.split(",")[1], "base64");
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    await mkdir("test-results", { recursive: true });
    await writeFile("test-results/algorithm-gallery.png", bytes);
    expect(
      (
        await page.request.post(base + "/unpublish", {
          headers,
          data: { expectedPublicationRevisionNumber: 1 },
        })
      ).status()
    ).toBe(200);
    for (const scene of dto.scenes) {
      expect((await reader.request.get(scene.imageUrl)).status()).toBe(404);
      expect(
        (
          await reader.request.post(
            scene.imageUrl.replace(/\/export\.svg$/, "/simulations/0/run"),
            { data: scene.simulations[0].trace.input }
          )
        ).status()
      ).toBe(404);
    }
  } finally {
    await context.close();
    await noJs.close();
  }
});
