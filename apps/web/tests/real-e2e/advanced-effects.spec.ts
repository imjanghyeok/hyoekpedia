import { mkdir, writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";
import {
  effectStarter,
  effectNames,
  effectProgress,
  type EffectKind,
} from "../../src/components/visual-motion/effect-types";
import { effectFrame } from "../../src/components/visual-motion/effect-math";

function sameGeometry(actual: unknown, expected: unknown) {
  if (typeof expected === "number") {
    expect(actual).toBeCloseTo(expected, 6);
    return;
  }
  if (Array.isArray(expected)) {
    expect(Array.isArray(actual)).toBe(true);
    expect(actual).toHaveLength(expected.length);
    expected.forEach((value, index) => sameGeometry((actual as unknown[])[index], value));
  } else if (expected !== null && typeof expected === "object") {
    expect(Object.keys(actual as object).sort()).toEqual(Object.keys(expected).sort());
    for (const [key, value] of Object.entries(expected))
      sameGeometry((actual as Record<string, unknown>)[key], value);
  } else expect(actual).toEqual(expected);
}
test("owner edits geometric effects and reader controls match authoritative previews, immutable review and revocation", async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  await login(page);
  await page.goto("/workspace/visual-explanations/new");
  await page.getByRole("tab", { name: "효과·3D", exact: true }).click();
  const inspector = page.getByRole("region", { name: "효과와 3D 편집", exact: true });
  await inspector.getByRole("button", { name: "그래픽 추가", exact: true }).click();
  const selector = inspector.getByRole("combobox", { name: "편집할 그래픽", exact: true });
  const id = await selector.inputValue();
  const x = inspector.getByLabel("가로 (0~1)", { exact: true }).first();
  await x.fill("-");
  await expect(page.getByRole("button", { name: "그림 저장", exact: true })).toBeDisabled();
  await selector.selectOption("");
  await page.getByRole("tab", { name: "실험", exact: true }).click();
  await expect(page.getByRole("button", { name: "그림 저장", exact: true })).toBeDisabled();
  await page.getByRole("tab", { name: "효과·3D", exact: true }).click();
  await selector.selectOption(id);
  await expect(x).toHaveValue("-");
  await x.fill("0.2");
  const handle = page.getByRole("button", { name: "선 점 1", exact: true });
  await handle.focus();
  await handle.press("ArrowRight");
  await expect(x).toHaveValue("0.21000000000000002");
  await handle.scrollIntoViewIfNeeded();
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 16, box.y + box.height / 2 + 8, { steps: 3 });
  await page.mouse.up();
  expect(Number(await x.inputValue())).toBeGreaterThan(0.21);
  await page.getByRole("button", { name: "실행 취소", exact: true }).click();
  await expect(x).toHaveValue("0.21000000000000002");
  await inspector.getByLabel("잠금", { exact: true }).check();
  await expect(x).toBeDisabled();
  await expect(handle).toHaveCount(0);
  await inspector.getByLabel("잠금", { exact: true }).uncheck();
  await inspector.getByLabel("캔버스 클릭으로 점 추가", { exact: true }).check();
  const pathGraphic = page.getByRole("button", {
    name: "그래픽 효과: " + effectNames.PATH_DRAW,
    exact: true,
  });
  await pathGraphic.scrollIntoViewIfNeeded();
  const graphicBox = (await pathGraphic.boundingBox())!;
  await page.mouse.click(
    graphicBox.x + graphicBox.width * 0.5,
    graphicBox.y + graphicBox.height * 0.5
  );
  await expect(page.getByRole("button", { name: "선 점 5", exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "실행 취소", exact: true }).click();
  await expect(page.getByRole("button", { name: "선 점 5", exact: true })).toHaveCount(0);
  await inspector.getByLabel("캔버스 클릭으로 점 추가", { exact: true }).uncheck();
  await inspector.getByLabel("숨김", { exact: true }).check();
  await expect(pathGraphic).toHaveCount(0);
  await inspector.getByLabel("숨김", { exact: true }).uncheck();
  await expect(pathGraphic).toHaveCount(1);
  await inspector
    .getByRole("combobox", { name: "그래픽 종류", exact: true })
    .selectOption("SCENE_3D");
  await inspector.getByRole("button", { name: "그래픽 추가", exact: true }).click();
  await inspector.getByRole("combobox", { name: "객체 모양", exact: true }).selectOption("SPHERE");
  await inspector.getByLabel("가로 크기", { exact: true }).fill("30");
  await expect(inspector.getByLabel("세로 크기", { exact: true })).toHaveCount(0);
  await expect(inspector.getByLabel("깊이", { exact: true })).toHaveCount(0);
  await selector.selectOption(id);

  await page.getByRole("button", { name: "그림 저장", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/visual-explanations\/[a-f0-9-]+$/);
  await page.reload();
  await page.getByRole("tab", { name: "효과·3D", exact: true }).click();
  await selector.selectOption(id);
  await expect(x).toHaveValue("0.21000000000000002");
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const projectId = page.url().split("/").at(-1);
  const stored = await (
    await page.request.get("/api/workspace/visual-projects/" + projectId)
  ).json();
  const sphere = stored.scenes[0].effects[1].space.objects[0];
  expect([sphere.width, sphere.height, sphere.depth]).toEqual([30, 30, 30]);
  expect(sphere.shape).toBe("SPHERE");
  const effects = (Object.keys(effectNames) as EffectKind[])
    .filter((kind) => kind !== "PLAYGROUND")
    .map((kind, i) => effectStarter(kind, "PRIVATE_EFFECT_" + i));
  for (const mode of ["EXPLODE", "ISOMETRIC"] as const) {
    const item = effectStarter("SCENE_3D", "PRIVATE_" + mode);
    item.space!.mode = mode;
    item.title = mode;
    effects.push(item);
  }
  effects[4].lines = {
    text: [
      "<script>globalThis.__effectExecuted=true</script>",
      "fetch('private')",
      "plain text retained",
    ],
  };
  for (const item of effects) {
    for (const time of [0, 4000, 8000]) {
      const response = await page.request.post("/api/workspace/visual-effect-preview", {
        headers,
        data: { effect: item, timeMillis: time },
      });
      expect(response.status()).toBe(200);
      expect(response.headers()["cache-control"]).toContain("no-store");
      const preview = await response.json();
      sameGeometry(
        preview.frame,
        effectFrame(preview.effect, effectProgress(preview.effect, time))
      );
      expect(preview.svg).not.toMatch(/PRIVATE_|<script|foreignObject/);
    }
    expect(
      (
        await page.request.post("/api/workspace/visual-effect-preview", {
          headers,
          data: { effect: { ...item, script: "fetch('private')" }, timeMillis: 0 },
        })
      ).status()
    ).toBe(400);
  }
  const hidden = {
    ...effectStarter("TERMINAL", "PRIVATE_HIDDEN"),
    hidden: true,
    title: "SECRET_GRAPHIC",
  };
  const saved = await page.request.put("/api/workspace/visual-projects/" + projectId, {
    headers,
    data: {
      expectedRevisionNumber: 1,
      schemaVersion: 1,
      scenes: effects.map((effect, i) => ({
        ...stored.scenes[0],
        id: "PRIVATE_SCENE_" + i,
        effects: [effect, { ...hidden, id: "PRIVATE_HIDDEN_" + i }],
        playbackDrive: i === 0 ? "SCROLL" : "TIMELINE",
      })),
    },
  });
  expect(saved.status()).toBe(200);
  const base = "/api/workspace/visual-projects/" + projectId + "/publication",
    slug = "synthetic-advanced-effects";
  const review = await page.request.post(base + "/review", {
    headers,
    data: {
      expectedProjectRevisionNumber: 2,
      revisionNumber: 2,
      title: "합성 고급 그래픽",
      summary: "수치 기반 모션과 3D",
      slug,
      visibility: "PUBLIC",
      scenes: effects.map((_, sceneIndex) => ({
        sceneIndex,
        caption: "효과 " + sceneIndex,
        transcript: "소유자가 검토한 합성 자료",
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
    viewport: { width: 1100, height: 800 },
  });
  try {
    const reader = await context.newPage();
    await reader.goto("/visuals/" + slug);
    const dto = await (await reader.request.get("/api/public/visuals/" + slug)).json();
    expect(dto.scenes).toHaveLength(10);
    expect(JSON.stringify(dto)).not.toMatch(/PRIVATE_|SECRET_GRAPHIC|"locked"|"hidden"/);
    for (const scene of dto.scenes) {
      expect(scene.motion.effects).toHaveLength(1);
      expect((await reader.request.get(scene.imageUrl)).status()).toBe(200);
    }
    await expect(reader.getByTestId("effect-frame")).toHaveCount(10);
    const firstTime = reader.getByLabel("흐름 시간", { exact: true }).first();
    await firstTime.fill("4000");
    await expect(reader.getByTestId("effect-frame").first()).toHaveAttribute(
      "data-effect-progress",
      "0.5"
    );
    await reader.getByLabel("스크롤에 맞춰 재생", { exact: true }).uncheck();
    await firstTime.fill("1234");
    await reader.evaluate(() => window.scrollBy(0, 100));
    await expect(firstTime).toHaveValue("1234");
    await reader.getByLabel("스크롤에 맞춰 재생", { exact: true }).check();
    await reader.evaluate(() => window.scrollBy(0, 100));
    await expect.poll(async () => Number(await firstTime.inputValue())).not.toBe(1234);
    const compare = reader.getByRole("region", {
      name: effectNames.BEFORE_AFTER + " 조작",
      exact: true,
    });
    await compare.getByLabel("변경 전후 비교", { exact: true }).fill("25");
    await expect(reader.getByTestId("effect-frame").nth(6)).toHaveAttribute(
      "data-effect-progress",
      "0.25"
    );
    const space = reader.getByRole("region", { name: effectNames.SCENE_3D + " 조작", exact: true });
    await space.getByText(effectNames.SCENE_3D + " 시점", { exact: true }).click();
    await space.getByLabel("수평 회전", { exact: true }).fill("60");
    await expect(space.getByLabel("수평 회전", { exact: true })).toHaveValue("60");
    const stage = reader.getByTestId("effect-frame").nth(7);
    await stage.scrollIntoViewIfNeeded();
    const rect = (await stage.boundingBox())!;
    await reader.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await reader.mouse.down();
    await reader.mouse.move(rect.x + rect.width / 2 + 30, rect.y + rect.height / 2 + 10, {
      steps: 3,
    });
    await reader.mouse.up();
    expect(
      Number(await space.getByLabel("수평 회전", { exact: true }).inputValue())
    ).toBeGreaterThan(60);
    await space.getByLabel("확대", { exact: true }).fill("1.5");
    await space.getByRole("button", { name: "기본 시점", exact: true }).click();
    await expect(space.getByLabel("확대", { exact: true })).toHaveValue("1");
    expect(
      await reader.evaluate(() => Reflect.get(globalThis, "__effectExecuted"))
    ).toBeUndefined();
    await reader.setViewportSize({ width: 375, height: 812 });
    expect(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    const png = await reader.evaluate(
      async (urls: string[]) => {
        const canvas = document.createElement("canvas");
        canvas.width = 4000;
        canvas.height = 1920;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#0b1220";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < urls.length; i++) {
          const img = new Image();
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error("SVG decode failed"));
            img.src = urls[i];
          });
          ctx.drawImage(
            img,
            40,
            160,
            1000,
            640,
            (i % 4) * 1000,
            Math.floor(i / 4) * 640,
            1000,
            640
          );
        }
        return canvas.toDataURL("image/png");
      },
      dto.scenes.map((scene: { imageUrl: string }) => scene.imageUrl)
    );
    await mkdir("test-results", { recursive: true });
    await writeFile("test-results/advanced-effects.png", Buffer.from(png.split(",")[1], "base64"));
    const changed = await page.request.put("/api/workspace/visual-projects/" + projectId, {
      headers,
      data: {
        expectedRevisionNumber: 2,
        schemaVersion: 1,
        scenes: [{ ...stored.scenes[0], effects: [] }],
      },
    });
    expect(changed.status()).toBe(200);
    expect(await (await reader.request.get("/api/public/visuals/" + slug)).json()).toEqual(dto);
    const doc = await (
      await page.request.post("/api/workspace/documents", {
        headers,
        data: {
          type: "KNOWLEDGE",
          title: "합성 효과 문서",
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
            slug: "synthetic-effects-document",
            visibility: "PUBLIC",
          },
        })
      ).status()
    ).toBe(200);
    expect(
      (
        await (
          await reader.request.get("/api/public/documents/synthetic-effects-document/visuals")
        ).json()
      )[0].scenes
    ).toHaveLength(10);
    const reduced = await browser.newContext({
      baseURL: process.env.REAL_E2E_WEB_URL,
      reducedMotion: "reduce",
      viewport: { width: 375, height: 812 },
    });
    try {
      const p = await reduced.newPage();
      await p.goto("/visuals/" + slug);
      await expect(p.getByRole("button", { name: "재생", exact: true })).toHaveCount(0);
      await expect(p.getByLabel("스크롤에 맞춰 재생", { exact: true })).toBeDisabled();
      await expect(p.getByTestId("effect-frame").first()).toHaveAttribute(
        "data-effect-progress",
        "1"
      );
    } finally {
      await reduced.close();
    }
    const noJs = await browser.newContext({
      baseURL: process.env.REAL_E2E_WEB_URL,
      javaScriptEnabled: false,
    });
    try {
      const p = await noJs.newPage();
      await p.goto("/visuals/" + slug);
      await p.getByText(effectNames.TERMINAL + " 데이터", { exact: true }).click();
      await expect(
        p.locator("pre").filter({ hasText: "<script>globalThis.__effectExecuted=true</script>" })
      ).toBeVisible();
      await expect(p.getByLabel("변경 전후 비교", { exact: true })).toHaveCount(0);
      await expect(p.getByLabel("수평 회전", { exact: true })).toHaveCount(0);
      await expect(p.getByRole("button", { name: "재생", exact: true })).toHaveCount(0);
    } finally {
      await noJs.close();
    }
    expect(
      (
        await page.request.post(base + "/unpublish", {
          headers,
          data: { expectedPublicationRevisionNumber: 1 },
        })
      ).status()
    ).toBe(200);
    expect((await reader.request.get("/api/public/visuals/" + slug)).status()).toBe(404);
    for (const scene of dto.scenes)
      expect((await reader.request.get(scene.imageUrl)).status()).toBe(404);
    expect(
      await (
        await reader.request.get("/api/public/documents/synthetic-effects-document/visuals")
      ).json()
    ).toEqual([]);
  } finally {
    await context.close();
  }
});
