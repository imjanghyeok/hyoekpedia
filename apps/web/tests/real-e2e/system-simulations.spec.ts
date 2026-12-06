import { mkdir, writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";
import { simulationStarter } from "../../src/components/visual-motion/simulation-types";
test("system editor and readers calculate timed leases, partition assignment and typed scheduling with reviewed immutable snapshots", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await login(page);
  await page.goto("/workspace/visual-explanations/new");
  await page.getByRole("tab", { name: "실험", exact: true }).click();
  await page
    .getByRole("combobox", { name: "알고리즘 종류", exact: true })
    .selectOption("LOAD_BALANCER");
  await page.getByRole("button", { name: "알고리즘 추가", exact: true }).click();
  const requests = page.getByLabel("요청 (도착 시간, 처리 시간 · ms)", { exact: true });
  await requests.fill("0,");
  await expect(page.getByRole("button", { name: "그림 저장", exact: true })).toBeDisabled();
  const selector = page.getByRole("combobox", { name: "편집할 알고리즘", exact: true }),
    id = await selector.inputValue();
  await selector.selectOption("");
  await expect(page.getByRole("button", { name: "그림 저장", exact: true })).toBeDisabled();
  await selector.selectOption(id);
  await expect(requests).toHaveValue("0,");
  await requests.fill("0, 100\n0, 1\n1, 100\n2, 100");
  await page.getByLabel("서버 수 (1~8)", { exact: true }).fill("2");
  await page
    .getByRole("combobox", { name: "배정 방식", exact: true })
    .selectOption("LEAST_CONNECTIONS");
  await expect(
    page.getByRole("button", { name: "알고리즘: 로드밸런서", exact: true })
  ).toHaveAttribute("data-simulation-image-ready", "true");
  await page.getByRole("button", { name: "그림 저장", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/visual-explanations\/[a-f0-9-]+$/);
  await page.reload();
  await page.getByRole("tab", { name: "실험", exact: true }).click();
  await selector.selectOption(id);
  await expect(requests).toHaveValue("0, 100\n0, 1\n1, 100\n2, 100");
  const owner = await (await page.request.get("/api/workspace/owner")).json(),
    headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const projectId = page.url().split("/").at(-1),
    stored = await (await page.request.get("/api/workspace/visual-projects/" + projectId)).json();
  const lb = stored.scenes[0].simulations[0],
    kafka = simulationStarter("KAFKA", "PRIVATE_KAFKA"),
    event = simulationStarter("EVENT_LOOP", "PRIVATE_EVENT");
  expect(
    (
      await page.request.put("/api/workspace/visual-projects/" + projectId, {
        headers,
        data: {
          expectedRevisionNumber: 1,
          schemaVersion: 1,
          scenes: [lb, kafka, event].map((item, i) => ({
            ...stored.scenes[0],
            id: "PRIVATE_SYSTEM_SCENE_" + i,
            simulations: [item],
          })),
        },
      })
    ).status()
  ).toBe(200);
  const base = "/api/workspace/visual-projects/" + projectId + "/publication",
    slug = "synthetic-system-models";
  const review = await page.request.post(base + "/review", {
    headers,
    data: {
      expectedProjectRevisionNumber: 2,
      revisionNumber: 2,
      title: "합성 시스템 모형",
      summary: "실제 배정과 작업 순서",
      slug,
      visibility: "PUBLIC",
      scenes: [0, 1, 2].map((sceneIndex) => ({
        sceneIndex,
        caption: "시스템 " + sceneIndex,
        transcript: "입력형 계산 모형",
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
    reducedMotion: "reduce",
  });
  try {
    const reader = await context.newPage();
    await reader.goto("/visuals/" + slug);
    const dto = await (await reader.request.get("/api/public/visuals/" + slug)).json(),
      items = dto.scenes.map((s: { simulations: unknown[] }) => s.simulations[0]);
    expect(JSON.stringify(dto)).not.toContain("PRIVATE_");
    expect(items[0].trace.outcome.assignments).toEqual([0, 1, 1, 0]);
    expect(items[0].trace.outcome.metrics.peakConcurrent).toBe(3);
    expect(items[1].trace.outcome.assignments).toEqual([0, 0, 0, 1, 1, 1, 2, 2]);
    expect(items[2].trace.outcome.assignments).toEqual([0, 3, 1, 2]);
    const experiments = ["로드밸런서", "Kafka 파티션 배정", "이벤트 루프"].map((name) =>
      reader.getByRole("region", { name: name + " 실험", exact: true })
    );
    for (const experiment of experiments) {
      await experiment.getByRole("button", { name: "이전 단계", exact: true }).click();
      await experiment.locator("summary", { hasText: "입력 바꿔 실험하기" }).click();
    }
    await experiments[0]
      .getByRole("combobox", { name: "배정 방식", exact: true })
      .selectOption("WEIGHTED_RR");
    await experiments[0]
      .getByLabel("서버별 가중치 (쉼표로 구분, 각각 1~10)", { exact: true })
      .fill("3, 1");
    await experiments[0].getByRole("button", { name: "새 입력 계산", exact: true }).click();
    await expect(experiments[0].locator("output")).toHaveText(/^1 \/ /);
    await experiments[1]
      .getByRole("combobox", { name: "배정 방식", exact: true })
      .selectOption("ROUND_ROBIN");
    await experiments[1].getByRole("button", { name: "새 입력 계산", exact: true }).click();
    await expect(experiments[1].locator("output")).toHaveText(/^1 \/ /);
    await experiments[2].getByRole("button", { name: "작업 추가", exact: true }).click();
    const fifth = experiments[2].getByRole("group", { name: "작업 5", exact: true });
    await fifth.getByLabel("이름", { exact: true }).fill("추가Timer");
    await fifth.getByRole("combobox", { name: "종류", exact: true }).selectOption("TIMER");
    await fifth.getByLabel("대기 시간 (ms)", { exact: true }).fill("20");
    await experiments[2].getByRole("button", { name: "새 입력 계산", exact: true }).click();
    await expect(experiments[2].locator("output")).toHaveText(/^1 \/ /);
    const changes = [
      {
        ...lb.input,
        workload: {
          policy: "WEIGHTED_RR",
          serverCount: 2,
          weights: [3, 1],
          requests: lb.input.workload.requests,
        },
      },
      { ...kafka.input, kafka: { ...kafka.input.kafka, policy: "ROUND_ROBIN" } },
      {
        ...event.input,
        program: {
          tasks: [
            ...event.input.program!.tasks,
            { kind: "TIMER", label: "추가Timer", delayMillis: 20, children: [] },
          ],
        },
      },
    ];
    for (let i = 0; i < 3; i++) {
      const runPath = dto.scenes[i].imageUrl.replace(/\/export\.svg$/, "/simulations/0/run");
      const result = await reader.request.post(runPath, { data: changes[i] });
      expect(result.status()).toBe(200);
      const trace = await result.json();
      if (i === 0) expect(trace.outcome.assignments).toEqual([0, 0, 1, 0]);
      if (i === 1) expect(trace.outcome.assignments).toEqual([0, 1, 2, 0, 1, 2, 0, 1]);
      if (i === 2) {
        expect(trace.outcome.assignments).toEqual([0, 3, 1, 2, 4]);
        expect(trace.outcome.metrics.finishedMillis).toBe(20);
      }
      const invalid = { ...changes[i], script: "fetch('private')" };
      expect((await reader.request.post(runPath, { data: invalid })).status()).toBe(400);
    }
    expect(
      (await (await reader.request.get("/api/public/visuals/" + slug)).json()).scenes[0]
        .simulations[0].trace.outcome.assignments
    ).toEqual([0, 1, 1, 0]);
    expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    const png = await reader.evaluate(
      async (urls: string[]) => {
        const canvas = document.createElement("canvas");
        canvas.width = 3000;
        canvas.height = 640;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#0b1220";
        ctx.fillRect(0, 0, 3000, 640);
        for (let i = 0; i < urls.length; i++) {
          const img = new Image();
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error("SVG decode failed"));
            img.src = urls[i];
          });
          ctx.drawImage(img, 40, 160, 1000, 640, i * 1000, 0, 1000, 640);
        }
        return canvas.toDataURL("image/png");
      },
      dto.scenes.map((s: { imageUrl: string }) => s.imageUrl)
    );
    const bytes = Buffer.from(png.split(",")[1], "base64");
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    await mkdir("test-results", { recursive: true });
    await writeFile("test-results/system-models.png", bytes);
    const doc = await (
      await page.request.post("/api/workspace/documents", {
        headers,
        data: {
          type: "KNOWLEDGE",
          title: "합성 시스템 문서",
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
            slug: "synthetic-system-document",
            visibility: "PUBLIC",
          },
        })
      ).status()
    ).toBe(200);
    expect(
      (
        await (
          await reader.request.get("/api/public/documents/synthetic-system-document/visuals")
        ).json()
      )[0].scenes
    ).toHaveLength(3);
    const staticContext = await browser.newContext({
      baseURL: process.env.REAL_E2E_WEB_URL,
      javaScriptEnabled: false,
    });
    try {
      const staticPage = await staticContext.newPage();
      await staticPage.goto("/visuals/" + slug);
      const staticOutcome = staticPage
        .getByRole("region", { name: "이벤트 루프 실험", exact: true })
        .locator('p[aria-live="polite"]');
      await expect(staticOutcome).toBeVisible();
      await expect(staticOutcome).toHaveText(
        "완료 · 실행 시작 순서가 아래에 남고 stack과 queue는 모두 비었습니다."
      );
      await expect(
        staticPage.getByRole("button", { name: "새 입력 계산", exact: true })
      ).toHaveCount(0);
    } finally {
      await staticContext.close();
    }
    expect(
      (
        await page.request.post(base + "/unpublish", {
          headers,
          data: { expectedPublicationRevisionNumber: 1 },
        })
      ).status()
    ).toBe(200);
    for (let i = 0; i < 3; i++) {
      expect((await reader.request.get(dto.scenes[i].imageUrl)).status()).toBe(404);
      expect(
        (
          await reader.request.post(
            dto.scenes[i].imageUrl.replace(/\/export\.svg$/, "/simulations/0/run"),
            { data: changes[i] }
          )
        ).status()
      ).toBe(404);
    }
    expect(
      await (
        await reader.request.get("/api/public/documents/synthetic-system-document/visuals")
      ).json()
    ).toEqual([]);
  } finally {
    await context.close();
  }
});
