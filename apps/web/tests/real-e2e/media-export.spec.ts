import { mkdir, writeFile } from "node:fs/promises";
import { Input, BufferSource, MP4 } from "mediabunny";
import { expect, test, type Download } from "@playwright/test";
import { login } from "./owner-login";
import { openVisualDetails } from "./visual-authoring";
import { effectStarter } from "../../src/components/visual-motion/effect-types";

async function bytes(download: Download) {
  const stream = await download.createReadStream();
  const parts: Buffer[] = [];
  for await (const part of stream!) parts.push(Buffer.from(part));
  return Buffer.concat(parts);
}
test("actual GIF and AVC MP4 encode saved frames, decode equivalent pixels, cancel failures and retain private content", async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const effect = {
    ...effectStarter("PATH_DRAW", "private-media-effect", 1000),
    x: 60,
    y: 360,
    width: 900,
    height: 360,
  };
  const response = await page.request.post("/api/workspace/visual-projects", {
    headers: { [owner.csrfHeaderName]: owner.csrfToken },
    data: {
      schemaVersion: 1,
      scenes: [
        {
          id: "private-media-scene",
          width: 1080,
          height: 1920,
          durationMillis: 1000,
          elements: [],
          connections: [],
          animations: [],
          effects: [effect],
          graphics: [
            {
              id: "private-media-counter",
              kind: "COUNTER",
              x: 60,
              y: 40,
              width: 900,
              height: 240,
              label: "처리 완료",
              unit: "개",
              maxValue: 100,
              color: "CYAN",
              hidden: false,
              keyframes: [
                { timeMillis: 0, value: 0, text: "" },
                { timeMillis: 1000, value: 100, text: "" },
              ],
              interpolation: "LINEAR",
              orientation: "HORIZONTAL",
            },
          ],
        },
      ],
    },
  });
  expect(response.status()).toBe(201);
  const project = await response.json();
  const base = `/api/workspace/visual-projects/${project.id}/revisions/1/scenes/0/`;
  const plan = await (await page.request.get(base + "frame-plan")).json();
  await page.goto(`/workspace/visual-explanations/${project.id}`);
  await openVisualDetails(page);
  const exporter = page.getByRole("region", { name: "GIF·MP4 영상 내보내기" });
  await exporter.getByLabel("끝 시점 (밀리초)").fill("1000");
  const files: { format: "gif" | "mp4"; encoded: string; count: number; fps: number }[] = [];
  await mkdir("test-results", { recursive: true });
  for (const format of ["gif", "mp4"] as const) {
    await exporter.getByLabel("영상 형식").selectOption(format);
    await exporter.getByRole("button", { name: "영상 만들기", exact: true }).click();
    await expect(
      exporter.getByRole("button", { name: format.toUpperCase() + " 파일 다운로드" })
    ).toBeVisible({ timeout: 45000 });
    const event = page.waitForEvent("download");
    await exporter.getByRole("button", { name: format.toUpperCase() + " 파일 다운로드" }).click();
    const download = await event;
    expect(download.suggestedFilename()).toBe("visual-scene." + format);
    const data = await bytes(download);
    expect(data.length).toBeGreaterThan(500);
    expect(data.length).toBeLessThan(16 * 1024 * 1024);
    await writeFile("test-results/actual-scene." + format, data);
    if (format === "gif") {
      expect(data.subarray(0, 6).toString()).toBe("GIF89a");
      expect(data.readUInt16LE(6)).toBe(640);
    } else {
      expect(data.subarray(4, 8).toString()).toBe("ftyp");
      const input = new Input({ source: new BufferSource(data), formats: [MP4] });
      try {
        const track = await input.getPrimaryVideoTrack();
        expect(track).not.toBeNull();
        expect(await track!.getCodec()).toBe("avc");
        expect(await track!.getDisplayWidth()).toBe(640);
        expect(await track!.getDisplayHeight()).toBe(440);
        const stats = await track!.computePacketStats();
        expect(stats.packetCount).toBe(30);
        expect(stats.averagePacketRate).toBeCloseTo(30, 3);
        expect(await track!.computeDuration()).toBeCloseTo(1, 4);
      } finally {
        input.dispose();
      }
      const video = exporter.getByLabel("생성한 MP4 파일 미리보기");
      await expect(video).toBeVisible();
      expect(await video.evaluate((el) => (el as HTMLVideoElement).videoWidth)).toBe(640);
    }
    files.push({
      format,
      encoded: data.toString("base64"),
      count: format === "gif" ? 10 : 30,
      fps: format === "gif" ? 10 : 30,
    });
  }
  const decoded = await page.evaluate(
    async ({ files, base, plan }) => {
      type Decoder = new (options: { data: ArrayBuffer; type: string }) => {
        tracks: { ready: Promise<unknown>; selectedTrack: { frameCount: number } | null };
        decode: (options: { frameIndex: number }) => Promise<{ image: VideoFrame }>;
        close: () => void;
      };
      const Decoder = Reflect.get(globalThis, "ImageDecoder") as Decoder;
      async function expected(time: number) {
        const img = new Image();
        img.src = base + "frame.svg?timeMillis=" + time;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 440;
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        ctx.fillStyle = "#0b1220";
        ctx.fillRect(0, 0, 640, 440);
        ctx.drawImage(
          img,
          0,
          0,
          1080,
          plan.contentHeight,
          0,
          0,
          640,
          (plan.contentHeight * 640) / 1080
        );
        img.removeAttribute("src");
        return ctx.getImageData(0, 0, 640, 440).data;
      }
      function distance(a: Uint8ClampedArray, b: Uint8ClampedArray) {
        let total = 0,
          foreground = 0,
          count = 0;
        for (let i = 0; i < a.length; i += 4) {
          const error =
            Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
          total += error;
          if (a[i] + a[i + 1] + a[i + 2] > 160) {
            foreground += error;
            count++;
          }
        }
        return {
          mean: total / ((a.length / 4) * 3),
          foreground: foreground / Math.max(1, count * 3),
          count,
        };
      }
      const output = [];
      for (const file of files) {
        const buffer = Uint8Array.from(atob(file.encoded), (ch) => ch.charCodeAt(0)).buffer;
        const decoder =
          file.format === "gif" ? new Decoder({ data: buffer, type: "image/gif" }) : undefined;
        let video: HTMLVideoElement | undefined, url: string | undefined;
        try {
          if (decoder) {
            await decoder.tracks.ready;
            if (decoder.tracks.selectedTrack?.frameCount !== file.count)
              throw new Error("GIF frame count");
          } else {
            url = URL.createObjectURL(new Blob([buffer], { type: "video/mp4" }));
            video = document.createElement("video");
            video.src = url;
            await new Promise<void>((resolve, reject) => {
              video!.onloadedmetadata = () => resolve();
              video!.onerror = () => reject(new Error("MP4 decode"));
            });
          }
          const comparisons = [];
          for (const index of [0, Math.floor(file.count / 2), file.count - 1]) {
            const canvas = document.createElement("canvas");
            canvas.width = 640;
            canvas.height = 440;
            const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
            if (decoder) {
              const result = await decoder.decode({ frameIndex: index });
              ctx.drawImage(result.image, 0, 0);
              result.image.close();
            } else {
              video!.currentTime = index / file.fps + 0.001;
              await new Promise<void>((resolve, reject) => {
                video!.onseeked = () => resolve();
                video!.onerror = () => reject(new Error("MP4 seek"));
              });
              ctx.drawImage(video!, 0, 0);
            }
            const sourceTime = Math.round((index * 1000) / (file.count - 1));
            comparisons.push(
              distance(await expected(sourceTime), ctx.getImageData(0, 0, 640, 440).data)
            );
          }
          output.push({ format: file.format, comparisons });
        } finally {
          decoder?.close();
          if (video) {
            video.removeAttribute("src");
            video.load();
          }
          if (url) URL.revokeObjectURL(url);
        }
      }
      return output;
    },
    { files, base, plan }
  );
  for (const file of decoded)
    for (const comparison of file.comparisons) {
      expect(comparison.count).toBeGreaterThan(1000);
      expect(comparison.mean).toBeLessThan(8);
      expect(comparison.foreground).toBeLessThan(20);
    }
  await writeFile("test-results/media-decoded-comparison.json", JSON.stringify(decoded, null, 2));
  await exporter.screenshot({ path: "test-results/media-export-preview.png" });
  const worker = await page.request.get("/visual-runtime/media-worker.js");
  expect(worker.status()).toBe(200);
  expect(worker.headers()["content-security-policy"]).toContain("connect-src 'none'");
  expect(worker.headers()["content-security-policy"]).not.toContain("unsafe-eval");
  const manifest = await (
    await page.request.get("/visual-runtime/media-worker-manifest.json")
  ).json();
  const archive = await page.request.get(manifest.source.url);
  expect(archive.status()).toBe(200);
  const sourceBytes = await archive.body();
  const crypto = await import("node:crypto");
  expect(crypto.createHash("sha256").update(sourceBytes).digest("hex")).toBe(
    manifest.source.sha256
  );
  expect(await (await page.request.get("/third-party-notices.txt")).text()).toContain(
    manifest.source.url
  );
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/frame.svg?timeMillis=0", async (route) => {
    await blocked;
    await route.abort().catch(() => undefined);
  });
  await exporter.getByRole("button", { name: "영상 만들기", exact: true }).click();
  await expect(exporter.getByRole("button", { name: "생성 취소" })).toBeVisible();
  await exporter.getByRole("button", { name: "생성 취소" }).click();
  await expect(exporter.getByRole("status")).toHaveText("영상 생성을 취소했습니다.");
  release();
  await page.unroute("**/frame.svg?timeMillis=0");
  await page.route("**/visual-runtime/media-worker.js", (route) => route.abort());
  await exporter.getByRole("button", { name: "영상 만들기", exact: true }).click();
  await expect(exporter.getByRole("status")).toContainText("영상 생성에 실패했습니다.", {
    timeout: 15000,
  });
  await page.unroute("**/visual-runtime/media-worker.js");
  // Capability fault injection uses the actual codec bundle; it is not a second encoder.
  await page.route("**/visual-runtime/media-worker.js", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: 'Reflect.deleteProperty(globalThis, "VideoEncoder");\n' + (await response.text()),
    });
  });
  await exporter
    .getByRole("button", { name: "\uc601\uc0c1 \ub9cc\ub4e4\uae30", exact: true })
    .click();
  await expect(exporter.getByRole("status")).toContainText(
    "MP4 \uc778\ucf54\ub354\ub97c \uc9c0\uc6d0\ud558\uc9c0 \uc54a\uc2b5\ub2c8\ub2e4"
  );
  await page.unroute("**/visual-runtime/media-worker.js");
  // Virtual clock tests the 90s deadline, not elapsed real-time performance.
  await page.clock.install();
  let unblock!: () => void;
  const waiting = new Promise<void>((resolve) => (unblock = resolve));
  await page.route("**/frame.svg?timeMillis=0", async (route) => {
    await waiting;
    await route.abort().catch(() => undefined);
  });
  await exporter
    .getByRole("button", { name: "\uc601\uc0c1 \ub9cc\ub4e4\uae30", exact: true })
    .click();
  await expect(exporter.getByRole("button", { name: "\uc0dd\uc131 \ucde8\uc18c" })).toBeVisible();
  await page.clock.fastForward(90001);
  await expect(exporter.getByRole("status")).toContainText("90\ucd08 \ucc98\ub9ac \uc81c\ud55c");
  unblock();
  await page.unroute("**/frame.svg?timeMillis=0");
  await page.clock.resume();
  await exporter.getByLabel("영상 형식").selectOption("gif");
  await exporter.getByRole("button", { name: "영상 만들기", exact: true }).click();
  await expect(exporter.getByRole("button", { name: "GIF 파일 다운로드" })).toBeVisible({
    timeout: 45000,
  });
  const state = await (
    await page.request.get(`/api/workspace/visual-projects/${project.id}`)
  ).json();
  expect(state.currentRevisionNumber).toBe(1);
  expect(state.visibility).toBe("PRIVATE");
  const anonymous = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  try {
    expect((await anonymous.request.get(base + "frame-plan")).status()).toBe(401);
  } finally {
    await anonymous.close();
  }
});
