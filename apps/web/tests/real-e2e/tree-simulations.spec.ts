import { mkdir, writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";
import { simulationStarter } from "../../src/components/visual-motion/simulation-types";
test("tree editor retains incomplete operations, reloads saved work and approved trees compute real reader operations with immutable pins", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await login(page);
  await page.goto("/workspace/visual-explanations/new");
  await page.getByRole("tab", { name: "실험", exact: true }).click();
  await page
    .getByRole("combobox", { name: "알고리즘 종류", exact: true })
    .selectOption("BPLUS_TREE");
  await page.getByRole("button", { name: "알고리즘 추가", exact: true }).click();
  const operations = page.getByLabel("트리 작업 (한 줄에 INSERT·DELETE·SELECT와 키)", {
    exact: true,
  });
  await operations.fill("INSERT");
  await expect(page.getByRole("button", { name: "그림 저장", exact: true })).toBeDisabled();
  const selector = page.getByRole("combobox", { name: "편집할 알고리즘", exact: true }),
    id = await selector.inputValue();
  await selector.selectOption("");
  await expect(page.getByRole("button", { name: "그림 저장", exact: true })).toBeDisabled();
  await selector.selectOption(id);
  await expect(operations).toHaveValue("INSERT");
  const text =
    "INSERT 1\nINSERT 2\nINSERT 3\nINSERT 4\nINSERT 5\nINSERT 6\nDELETE 1\nDELETE 2\nSELECT 5";
  await operations.fill(text);
  await expect(page.getByRole("button", { name: "알고리즘: B+tree", exact: true })).toHaveAttribute(
    "data-simulation-image-ready",
    "true"
  );
  await page.getByRole("button", { name: "그림 저장", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/visual-explanations\/[a-f0-9-]+$/);
  await page.reload();
  await page.getByRole("tab", { name: "실험", exact: true }).click();
  await selector.selectOption(id);
  await expect(operations).toHaveValue(text);
  const owner = await (await page.request.get("/api/workspace/owner")).json(),
    headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const projectId = page.url().split("/").at(-1),
    stored = await (await page.request.get("/api/workspace/visual-projects/" + projectId)).json();
  const plus = stored.scenes[0].simulations[0],
    btree = { ...simulationStarter("BTREE", "PRIVATE_BTREE"), input: plus.input };
  const update = await page.request.put("/api/workspace/visual-projects/" + projectId, {
    headers,
    data: {
      expectedRevisionNumber: 1,
      schemaVersion: 1,
      scenes: [
        { ...stored.scenes[0], simulations: [btree] },
        { ...stored.scenes[0], id: "PRIVATE_SECOND_TREE", simulations: [plus] },
      ],
    },
  });
  expect(update.status()).toBe(200);
  const base = "/api/workspace/visual-projects/" + projectId + "/publication",
    slug = "synthetic-tree-operations";
  const review = await page.request.post(base + "/review", {
    headers,
    data: {
      expectedProjectRevisionNumber: 2,
      revisionNumber: 2,
      title: "합성 트리 작업",
      summary: "실제 분할과 병합 검증",
      slug,
      visibility: "PUBLIC",
      scenes: [0, 1].map((sceneIndex) => ({
        sceneIndex,
        caption: sceneIndex === 0 ? "B-tree" : "B+tree",
        transcript: "실제 정수 작업을 계산한 트리",
      })),
    },
  });
  expect(review.status()).toBe(200);
  const publish = await page.request.post(base + "/publish", {
    headers,
    data: { reviewId: (await review.json()).reviewId, expectedPublicationRevisionNumber: 0 },
  });
  expect(publish.status()).toBe(200);
  const snapshot = (await publish.json()).currentSnapshot.snapshotId;
  const context = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    viewport: { width: 375, height: 812 },
  });
  try {
    const reader = await context.newPage();
    await reader.goto("/visuals/" + slug);
    const dto = await (await reader.request.get("/api/public/visuals/" + slug)).json(),
      image = dto.scenes[1].imageUrl,
      items = [dto.scenes[0].simulations[0], dto.scenes[1].simulations[0]];
    expect(items).toHaveLength(2);
    expect(JSON.stringify(dto)).not.toContain("PRIVATE_BTREE");
    for (const item of items) {
      expect(item.trace.outcome.values).toEqual([3, 4, 5, 6]);
      expect(item.trace.outcome.metrics.selectHits).toBe(1);
      expect(item.trace.frames.some((frame: { action: string }) => frame.action === "분할")).toBe(
        true
      );
      expect(item.trace.frames.at(-1).tree.nodes.length).toBeGreaterThan(1);
    }
    const experiment = reader.getByRole("region", { name: "B+tree 실험", exact: true });
    await experiment.getByRole("button", { name: "이전 단계", exact: true }).click();
    await expect(reader.getByTestId("simulation-overlay")).toBeVisible();
    await experiment.locator("summary", { hasText: "입력 바꿔 실험하기" }).click();
    await experiment
      .getByLabel("트리 작업 (한 줄에 INSERT·DELETE·SELECT와 키)", { exact: true })
      .fill("INSERT 10\nINSERT 4\nDELETE 4\nSELECT 10");
    await experiment.getByRole("button", { name: "새 입력 계산", exact: true }).click();
    await expect(experiment.locator("output")).toHaveText(/^1 \/ /);
    await experiment.locator("summary", { hasText: "모형·입력·계산 과정" }).click();
    await expect(experiment.locator("pre").last()).toContainText("10");
    expect(
      (await (await reader.request.get("/api/public/visuals/" + slug)).json()).scenes[1]
        .simulations[0].trace.outcome.values
    ).toEqual([3, 4, 5, 6]);
    const doc = await (
      await page.request.post("/api/workspace/documents", {
        headers,
        data: {
          type: "KNOWLEDGE",
          title: "합성 트리 문서",
          contentMarkdown: "본문",
          knowledgeMaturity: "SEED",
        },
      })
    ).json();
    expect(
      (
        await page.request.put("/api/workspace/documents/" + doc.id + "/visuals", {
          headers,
          data: { expectedRevisionNumber: 1, snapshotIds: [snapshot] },
        })
      ).status()
    ).toBe(200);
    expect(
      (
        await page.request.post("/api/workspace/documents/" + doc.id + "/review", {
          headers,
          data: { expectedRevisionNumber: 2 },
        })
      ).status()
    ).toBe(200);
    expect(
      (
        await page.request.post("/api/workspace/documents/" + doc.id + "/publish", {
          headers,
          data: {
            expectedRevisionNumber: 3,
            slug: "synthetic-tree-document",
            visibility: "PUBLIC",
          },
        })
      ).status()
    ).toBe(200);
    const pinned = await (
      await reader.request.get("/api/public/documents/synthetic-tree-document/visuals")
    ).json();
    expect(pinned[0].scenes[1].simulations[0].trace.outcome.values).toEqual([3, 4, 5, 6]);
    expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    const png = await reader.evaluate(
      async (urls: string[]) => {
        const canvas = document.createElement("canvas");
        canvas.width = 2160;
        canvas.height = 800;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#0b1220";
        ctx.fillRect(0, 0, 2160, 800);
        for (let i = 0; i < urls.length; i++) {
          const image = new Image();
          await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () => reject(new Error("Actual SVG decode failed"));
            image.src = urls[i];
          });
          ctx.drawImage(image, 0, 140, 1080, 700, i * 1080, 0, 1080, 700);
        }
        return canvas.toDataURL("image/png");
      },
      dto.scenes.map((scene: { imageUrl: string }) => scene.imageUrl)
    );
    const bytes = Buffer.from(png.split(",")[1], "base64");
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    await mkdir("test-results", { recursive: true });
    await writeFile("test-results/tree-operations.png", bytes);
    expect(
      (
        await page.request.post(base + "/unpublish", {
          headers,
          data: { expectedPublicationRevisionNumber: 1 },
        })
      ).status()
    ).toBe(200);
    expect((await reader.request.get(image)).status()).toBe(404);
    expect(
      (
        await reader.request.post(image.replace(/\/export\.svg$/, "/simulations/0/run"), {
          data: plus.input,
        })
      ).status()
    ).toBe(404);
    expect(
      await (
        await reader.request.get("/api/public/documents/synthetic-tree-document/visuals")
      ).json()
    ).toEqual([]);
  } finally {
    await context.close();
  }
});
