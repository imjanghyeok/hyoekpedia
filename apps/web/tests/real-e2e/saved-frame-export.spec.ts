import { expect, test, type Download } from "@playwright/test";
import { login } from "./owner-login";
import { openVisualDetails } from "./visual-authoring";
import { cueFrame } from "../../src/components/visual-motion/motion-timeline";
import { sceneMotion } from "../../src/app/workspace/visual-explanations/scene-motion";
import { effectStarter } from "../../src/components/visual-motion/effect-types";
import type { VisualScene } from "../../src/app/workspace/visual-explanations/visual-project-types";

async function bytes(download: Download) {
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

test("saved frame export matches reader time math and exact SVG raster pixels while preserving private revisions", async ({
  page,
  browser,
}) => {
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const scene: VisualScene = {
    id: "private-scene",
    width: 1080,
    height: 1920,
    durationMillis: 2000,
    elements: [
      {
        id: "a",
        type: "SEMANTIC_NODE",
        content: "브라우저",
        x: 60,
        y: 40,
        width: 240,
        height: 120,
        layer: 0,
        hidden: false,
        locked: false,
      },
      {
        id: "b",
        type: "SEMANTIC_NODE",
        content: "서버",
        x: 700,
        y: 40,
        width: 240,
        height: 120,
        layer: 1,
        hidden: false,
        locked: false,
      },
      {
        id: "private-hidden",
        type: "TEXT",
        content: "SECRET",
        x: 60,
        y: 1300,
        width: 600,
        height: 100,
        layer: 3,
        hidden: true,
        locked: false,
      },
    ],
    connections: [{ id: "private-edge", fromElementId: "a", toElementId: "b" }],
    animations: [
      {
        id: "private-motion",
        targetType: "CONNECTION",
        targetId: "private-edge",
        property: "CONNECTION_PROGRESS",
        startMillis: 0,
        durationMillis: 1000,
        easing: "EASE_IN_OUT",
        direction: "REVERSE",
        repeatCount: 2,
        color: "CYAN",
        size: 12,
        motionVersion: 1,
      },
    ],
    graphics: [
      {
        id: "private-counter",
        kind: "COUNTER",
        x: 60,
        y: 260,
        width: 600,
        height: 240,
        label: "처리량",
        unit: "개",
        maxValue: 100,
        color: "CYAN",
        hidden: false,
        keyframes: [
          { timeMillis: 0, value: 0, text: "" },
          { timeMillis: 2000, value: 100, text: "" },
        ],
        interpolation: "LINEAR",
        orientation: "HORIZONTAL",
      },
    ],
    effects: [
      {
        ...effectStarter("PATH_DRAW", "private-effect", 2000),
        x: 60,
        y: 600,
        width: 900,
        height: 400,
      },
    ],
  };
  scene.graphics!.push({
    id: "private-queue",
    kind: "QUEUE",
    x: 60,
    y: 1060,
    width: 900,
    height: 400,
    label: "대기열",
    unit: "개",
    maxValue: 100,
    color: "CYAN",
    hidden: false,
    keyframes: [
      { timeMillis: 0, value: 0, text: "" },
      { timeMillis: 2000, value: 100, text: "" },
    ],
    interpolation: "LINEAR",
    orientation: "HORIZONTAL",
  });
  const response = await page.request.post("/api/workspace/visual-projects", {
    headers: { [owner.csrfHeaderName]: owner.csrfToken },
    data: { schemaVersion: 1, scenes: [scene] },
  });
  expect(response.status()).toBe(201);
  const project = await response.json();
  const base = `/api/workspace/visual-projects/${project.id}/revisions/1/scenes/0/`;
  const before = await (await page.request.get(base + "export.svg")).body();
  for (const time of [0, 250, 500, 1000, 2000]) {
    const frame = await page.request.get(base + `frame.svg?timeMillis=${time}`);
    expect(frame.status()).toBe(200);
    expect(frame.headers()["cache-control"]).toBe("no-store");
    const source = await frame.text();
    expect(source).not.toMatch(/private-|SECRET|foreignObject|href=|<script/);
    const packet = await page.evaluate((source) => {
      const doc = new DOMParser().parseFromString(source, "image/svg+xml");
      const groups = [...doc.querySelectorAll("g")];
      return (
        groups.find((g) => g.querySelector('circle[fill="#ffffff"]'))?.getAttribute("transform") ??
        null
      );
    }, source);
    const expected = cueFrame(sceneMotion(scene)!.cues[0], time);
    if (!expected) expect(packet).toBeNull();
    else {
      const actual = packet!.match(/^translate\(([-\d.e]+) ([-\d.e]+)\)$/)!;
      expect(Number(actual[1])).toBeCloseTo(expected.x, 6);
      expect(Number(actual[2])).toBeCloseTo(expected.y, 6);
    }
  }
  await page.goto(`/workspace/visual-explanations/${project.id}`);
  await openVisualDetails(page);
  const exporter = page.getByRole("region", { name: "저장된 장면 내보내기" });
  await exporter.getByLabel("재생 시점의 프레임 내보내기").check();
  await exporter.getByLabel("프레임 시점 (밀리초)").fill("500");
  await exporter.getByRole("button", { name: "저장본 내보내기 미리보기" }).click();
  await expect(exporter.getByRole("button", { name: "PNG 다운로드" })).toBeEnabled();
  const frameUrl = base + "frame.svg?timeMillis=500";
  await expect(exporter.getByRole("img")).toHaveAttribute("src", frameUrl);
  const svgRequest = page.waitForEvent("download");
  await exporter.getByRole("button", { name: "SVG 다운로드" }).click();
  expect(await bytes(await svgRequest)).toEqual(await (await page.request.get(frameUrl)).body());
  const pngRequest = page.waitForEvent("download");
  await exporter.getByRole("button", { name: "PNG 다운로드" }).click();
  const png = await bytes(await pngRequest);
  const equality = await page.evaluate(
    async ({ frameUrl, png }) => {
      async function rgba(url: string) {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 1080;
        canvas.height = 1920;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(image, 0, 0);
        const result = ctx.getImageData(0, 0, 1080, 1920).data;
        image.removeAttribute("src");
        return result;
      }
      const a = await rgba(frameUrl),
        b = await rgba("data:image/png;base64," + png);
      return a.every((v, i) => v === b[i]);
    },
    { frameUrl, png: png.toString("base64") }
  );
  expect(equality).toBe(true);
  await exporter.getByLabel("프레임 시점 (밀리초)").fill("");
  await expect(exporter.getByRole("button", { name: "저장본 내보내기 미리보기" })).toBeDisabled();
  await exporter.getByLabel("프레임 시점 (밀리초)").fill("2001");
  await expect(exporter.getByRole("button", { name: "저장본 내보내기 미리보기" })).toBeDisabled();
  expect(await (await page.request.get(base + "export.svg")).body()).toEqual(before);
  const anonymous = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  try {
    expect((await anonymous.request.get(frameUrl)).status()).toBe(401);
    const publicationBase = `/api/workspace/visual-projects/${project.id}/publication`;
    const headers = { [owner.csrfHeaderName]: owner.csrfToken };
    const review = await page.request.post(publicationBase + "/review", {
      headers,
      data: {
        expectedProjectRevisionNumber: 1,
        revisionNumber: 1,
        title: "합성 프레임 대조",
        summary: "대기열 시간별 프레임 대조",
        slug: "synthetic-frame-parity",
        visibility: "PUBLIC",
        scenes: [
          {
            sceneIndex: 0,
            caption: "대기열의 각 시점",
            transcript: "0에서 시작해 같은 값과 빈 칸을 확인합니다.",
          },
        ],
      },
    });
    expect(review.status()).toBe(200);
    const published = await page.request.post(publicationBase + "/publish", {
      headers,
      data: { reviewId: (await review.json()).reviewId, expectedPublicationRevisionNumber: 0 },
    });
    expect(published.status()).toBe(200);
    const reader = await anonymous.newPage();
    await reader.goto("/visuals/synthetic-frame-parity");
    const timeline = reader.getByLabel("흐름 시간", { exact: true });
    await expect(timeline).toBeVisible();
    for (const time of [0, 1000, 2000]) {
      await timeline.fill(String(time));
      await expect(timeline).toHaveValue(String(time));
      const actual = await reader.locator('[data-kind="QUEUE"]').evaluate((el) => ({
        tiles: [...el.querySelectorAll('rect[rx="4"]')].map((r) =>
          ["x", "y", "width", "height", "opacity"].map((attr) => Number(r.getAttribute(attr) ?? 1))
        ),
        text: [...el.querySelectorAll("tspan")]
          .map((t) => t.textContent ?? "")
          .join("")
          .replace(/\s/g, ""),
      }));
      const source = await (await page.request.get(base + `frame.svg?timeMillis=${time}`)).text();
      const exported = await page.evaluate((source) => {
        const el = new DOMParser()
          .parseFromString(source, "image/svg+xml")
          .querySelector('[data-frame-kind="QUEUE"]')!;
        return {
          tiles: [...el.querySelectorAll('rect[rx="4"]')].map((r) =>
            ["x", "y", "width", "height", "opacity"].map((attr) =>
              Number(r.getAttribute(attr) ?? 1)
            )
          ),
          text: [...el.querySelectorAll("tspan")]
            .map((t) => t.textContent ?? "")
            .join("")
            .replace(/\s/g, ""),
        };
      }, source);
      expect(exported).toEqual(actual);
      expect(actual.tiles).toHaveLength(40);
    }
    const unpublish = await page.request.post(publicationBase + "/unpublish", {
      headers,
      data: { expectedPublicationRevisionNumber: 1 },
    });
    expect(unpublish.status()).toBe(200);
    expect(
      (await anonymous.request.get("/api/public/visuals/synthetic-frame-parity")).status()
    ).toBe(404);
  } finally {
    await anonymous.close();
  }
  const state = await (
    await page.request.get(`/api/workspace/visual-projects/${project.id}`)
  ).json();
  expect(state.currentRevisionNumber).toBe(1);
  expect(state.visibility).toBe("PRIVATE");
});
