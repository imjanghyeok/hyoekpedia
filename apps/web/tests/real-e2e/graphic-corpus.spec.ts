import { test, expect } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { login } from "./owner-login";

test("the approved motion redesign corpus renders readable bounded SVG and PNG references", async ({
  page,
}) => {
  const directory = process.env.MOTION_CORPUS_DIR;
  test.skip(!directory, "Full owner-approved corpus is supplied only for its redesign audit");
  test.setTimeout(600_000);
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const manifest = JSON.parse(
    await readFile(path.join(directory!, "manifest.json"), "utf8")
  ) as Record<string, { title: string; caption: string; transcript: string }>;
  expect(Object.keys(manifest)).toHaveLength(76);
  const figures = path.join(directory!, "figures");
  await mkdir(figures, { recursive: true });
  const evidence: Record<string, unknown> = {};
  const issues: string[] = [];
  for (const [key, entry] of Object.entries(manifest)) {
    try {
      const payloadText = await readFile(path.join(directory!, "projects", `${key}.json`), "utf8");
      const payload = JSON.parse(payloadText);
      const created = await page.request.post("/api/workspace/visual-projects", {
        headers,
        data: payload,
      });
      expect(created.status(), `${key} save`).toBe(201);
      const project = await created.json();
      const response = await page.request.post(
        `/api/workspace/visual-projects/${project.id}/publication/review`,
        {
          headers,
          data: {
            expectedProjectRevisionNumber: 1,
            revisionNumber: 1,
            title: entry.title,
            summary: entry.caption,
            slug: `audit-${key}`,
            visibility: "PUBLIC",
            scenes: [{ sceneIndex: 0, caption: entry.caption, transcript: entry.transcript }],
          },
        }
      );
      expect(response.status(), `${key} review`).toBe(200);
      const review = await response.json();
      const svg = await (await page.request.get(review.scenes[0].imageUrl)).text();
      await writeFile(path.join(figures, `${key}.svg`), svg);
      // Only the application-generated allowlisted SVG is mounted into this isolated QA page.
      await page.goto("about:blank");
      await page.setContent(svg);
      const glyphs = await page.locator("svg").evaluate((element) => {
        const labels = Array.from(element.querySelectorAll("text")).map((text) => {
          const bounds = text.getBBox();
          return {
            text: text.textContent,
            x: bounds.x,
            y: bounds.y,
            width: bounds.width,
            height: bounds.height,
            font: Number(
              text.getAttribute("font-size") ?? getComputedStyle(text).fontSize.replace("px", "")
            ),
          };
        });
        return labels;
      });
      const escaped = JSON.stringify(glyphs);
      expect(escaped, `${key} hidden IDs`).not.toContain("explain-");
      for (const label of glyphs) {
        expect(label.x, `${key}: left ${label.text}`).toBeGreaterThanOrEqual(0);
        expect(label.x + label.width, `${key}: right ${label.text}`).toBeLessThanOrEqual(1080);
        expect(label.y, `${key}: top ${label.text}`).toBeGreaterThanOrEqual(0);
        expect(label.y + label.height, `${key}: bottom ${label.text}`).toBeLessThanOrEqual(
          review.scenes[0].contentHeight
        );
        expect(label.font, `${key}: readable ${label.text}`).toBeGreaterThanOrEqual(28);
      }
      for (let i = 0; i < glyphs.length; i++)
        for (let j = i + 1; j < glyphs.length; j++) {
          const a = glyphs[i],
            b = glyphs[j];
          const intersects =
            a.x < b.x + b.width - 1 &&
            a.x + a.width > b.x + 1 &&
            a.y < b.y + b.height - 1 &&
            a.y + a.height > b.y + 1;
          expect(intersects, `${key}: overlapping ${a.text} / ${b.text}`).toBe(false);
        }
      const png = await page.evaluate(
        async ({ source, height }) => {
          const url = URL.createObjectURL(new Blob([source], { type: "image/svg+xml" }));
          try {
            const image = new Image();
            image.src = url;
            await image.decode();
            const canvas = document.createElement("canvas");
            canvas.width = 1080;
            canvas.height = height;
            canvas.getContext("2d")!.drawImage(image, 0, 0);
            return canvas.toDataURL("image/png").split(",")[1];
          } finally {
            URL.revokeObjectURL(url);
          }
        },
        { source: svg, height: review.scenes[0].contentHeight }
      );
      const bytes = Buffer.from(png, "base64");
      expect(bytes.readUInt32BE(16)).toBe(1080);
      expect(bytes.readUInt32BE(20)).toBe(review.scenes[0].contentHeight);
      await writeFile(path.join(figures, `${key}.png`), bytes);

      // Inspect actual React motion text at every authored frame and linear midpoint.
      await page.goto(`/workspace/visual-explanations/${project.id}`);
      const controls = page.getByLabel("흐름 재생 컨트롤", { exact: true });
      await expect(controls).toBeVisible();
      const scene = payload.scenes[0];
      const times = new Set<number>([0, scene.durationMillis]);
      for (const graphic of scene.graphics)
        for (let i = 0; i < graphic.keyframes.length; i++) {
          times.add(graphic.keyframes[i].timeMillis);
          if (i && graphic.interpolation === "LINEAR")
            times.add(
              Math.round(
                (graphic.keyframes[i - 1].timeMillis + graphic.keyframes[i].timeMillis) / 2 / 50
              ) * 50
            );
        }
      const framesChecked = [];
      for (const time of [...times].sort((a, b) => a - b)) {
        await page
          .getByLabel("흐름 시간", { exact: true })
          .fill(String(Math.round(time / 50) * 50));
        await expect(controls.locator("output")).toContainText(
          `${((Math.round(time / 50) * 50) / 1000).toFixed(1)} /`
        );
        const labels = await page.getByTestId("motion-overlay").evaluate((element) =>
          Array.from(element.querySelectorAll("text")).map((text) => {
            const b = text.getBBox();
            return {
              text: text.textContent,
              x: b.x,
              y: b.y,
              width: b.width,
              height: b.height,
              font: Number(
                text.getAttribute("font-size") ?? getComputedStyle(text).fontSize.replace("px", "")
              ),
            };
          })
        );
        for (const label of labels) {
          expect(label.x, `${key} ${time} left ${label.text}`).toBeGreaterThanOrEqual(0);
          expect(label.x + label.width, `${key} ${time} right ${label.text}`).toBeLessThanOrEqual(
            1080
          );
          expect(label.y + label.height, `${key} ${time} bottom ${label.text}`).toBeLessThanOrEqual(
            review.scenes[0].contentHeight
          );
          expect(label.font, `${key} ${time} font ${label.text}`).toBeGreaterThanOrEqual(28);
        }
        if (key === "tistory-52" && (time === 0 || time === 8000)) {
          // Compare actual composed pixels against the new frame: no reference text/solid arrow may bleed through.
          const overlayMarkup = await page
            .getByTestId("motion-overlay")
            .evaluate((overlay) => new XMLSerializer().serializeToString(overlay));
          const rasterPage = await page.context().newPage();
          await rasterPage.goto("about:blank");
          const composed = await rasterPage.evaluate(
            async ({ overlayMarkup, source }) => {
              const root = new DOMParser().parseFromString(source, "image/svg+xml").documentElement;
              const current = new DOMParser().parseFromString(
                overlayMarkup,
                "image/svg+xml"
              ).documentElement;
              current.setAttribute("width", "1080");
              current.setAttribute("height", "1920");
              root.appendChild(current);
              async function pixels(markup: string) {
                const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }));
                try {
                  const image = new Image();
                  image.src = url;
                  await image.decode();
                  const canvas = document.createElement("canvas");
                  canvas.width = 1080;
                  canvas.height = 1920;
                  canvas.getContext("2d")!.drawImage(image, 0, 0);
                  return canvas.getContext("2d")!;
                } finally {
                  URL.revokeObjectURL(url);
                }
              }
              const full = await pixels(new XMLSerializer().serializeToString(root));
              const frame = await pixels(new XMLSerializer().serializeToString(current));
              return Array.from(current.querySelectorAll('[data-testid="connector-mask"]')).every(
                (rect) => {
                  const x = Number(rect.getAttribute("x")),
                    y = Number(rect.getAttribute("y")),
                    w = Number(rect.getAttribute("width")),
                    h = Number(rect.getAttribute("height"));
                  const a = full.getImageData(x + 2, y + 2, w - 4, h - 4).data,
                    b = frame.getImageData(x + 2, y + 2, w - 4, h - 4).data;
                  return a.every((value, i) => value === b[i]);
                }
              );
            },
            { overlayMarkup, source: svg }
          );
          await rasterPage.close();
          expect(composed, `${key} ${time} masks stale reference graphics`).toBe(true);
        }
        framesChecked.push(time);
      }
      evidence[key] = {
        projectHash: createHash("sha256").update(payloadText).digest("hex"),
        svgHash: createHash("sha256").update(svg).digest("hex"),
        pngHash: createHash("sha256").update(bytes).digest("hex"),
        glyphs,
        framesChecked,
        contentHeight: review.scenes[0].contentHeight,
        renderer: review.rendererVersion,
        pngBytes: bytes.length,
      };
    } catch (error) {
      issues.push(`${key}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  await writeFile(
    path.join(directory!, "audit.json"),
    JSON.stringify(
      {
        passed: issues.length === 0,
        count: Object.keys(evidence).length,
        issues,
        diagrams: evidence,
      },
      null,
      2
    )
  );
  expect(
    issues,
    "Every diagram must pass; failures are collected rather than stopping at the first"
  ).toEqual([]);
});
