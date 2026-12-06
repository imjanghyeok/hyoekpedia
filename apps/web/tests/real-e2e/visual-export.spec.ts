import { openVisualDetails } from "./visual-authoring";
import { expect, test, type Download } from "@playwright/test";
import { login } from "./owner-login";
import { createStarterProject } from "../../src/app/workspace/visual-explanations/visual-project-types";
async function bytes(download: Download) {
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}
test("saved private scene previews and downloads the same SVG and PNG without exporting unsaved edits", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const payload = createStarterProject();
  payload.scenes[0].elements[3].id = "PRIVATE-caption-id";
  payload.scenes[0].elements[3].content = "한글 & <script> 경계";
  payload.scenes[0].elements.push({
    id: "PRIVATE-hidden-id",
    type: "TEXT",
    content: "SECRET hidden text",
    x: 80,
    y: 900,
    width: 600,
    height: 70,
    layer: 10,
    locked: false,
    hidden: true,
  });
  const created = await page.request.post("/api/workspace/visual-projects", {
    headers: { [owner.csrfHeaderName]: owner.csrfToken },
    data: payload,
  });
  expect(created.status()).toBe(201);
  const project = await created.json();
  const svgUrl = `/api/workspace/visual-projects/${project.id}/revisions/1/scenes/0/export.svg`;
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`/workspace/visual-explanations/${project.id}`);
  await openVisualDetails(page);
  const exporter = page.getByRole("region", { name: "저장된 장면 내보내기" });
  await expect(exporter.getByRole("button", { name: "SVG 다운로드" })).toBeDisabled();
  await page.getByRole("tab", { name: "속성", exact: true }).click();
  await openVisualDetails(page);
  await page.getByLabel("문구", { exact: true }).fill("UNSAVED export must exclude this");
  await expect(exporter.getByText(/미저장 편집은/)).toBeVisible();
  await exporter.getByRole("button", { name: "저장본 내보내기 미리보기" }).focus();
  await page.keyboard.press("Enter");
  await expect(exporter.getByRole("button", { name: "PNG 다운로드" })).toBeEnabled();
  await expect(exporter.getByRole("img")).toHaveAttribute("src", svgUrl);
  await exporter.screenshot({ path: "test-results/visual-export-mobile.png" });
  const served = await page.request.get(svgUrl);
  expect(served.status()).toBe(200);
  expect(served.headers()["cache-control"]).toContain("no-store");
  const svg = await served.body();
  expect(svg.toString()).toContain("한글 &amp; &lt;script&gt; 경계");
  for (const hidden of ["UNSAVED", "PRIVATE-caption-id", "PRIVATE-hidden-id", "SECRET", "<script>"])
    expect(svg.toString()).not.toContain(hidden);
  const svgDownload = page.waitForEvent("download");
  await exporter.getByRole("button", { name: "SVG 다운로드" }).click();
  const file = await svgDownload;
  expect(file.suggestedFilename()).toBe("visual-scene.svg");
  expect(await bytes(file)).toEqual(svg);
  const pngDownload = page.waitForEvent("download");
  await exporter.getByRole("button", { name: "PNG 다운로드" }).click();
  const pngFile = await pngDownload;
  const png = await bytes(pngFile);
  expect(pngFile.suggestedFilename()).toBe("visual-scene.png");
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(png.readUInt32BE(16)).toBe(1080);
  expect(png.readUInt32BE(20)).toBe(1920);
  await expect(page.getByLabel("문구", { exact: true })).toHaveValue(
    "UNSAVED export must exclude this"
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const anonymous = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  try {
    expect((await anonymous.request.get(svgUrl)).status()).toBe(401);
  } finally {
    await anonymous.close();
  }
  await page.route(`**${svgUrl}`, (route) =>
    route.fulfill({ status: 400, json: { code: "INVALID_STRUCTURE" } })
  );
  await exporter.getByRole("button", { name: "저장본 내보내기 미리보기" }).click();
  await expect(exporter.getByText(/텍스트가 상자 안에/)).toBeVisible();
  await page.unroute(`**${svgUrl}`);
  await page.route(`**${svgUrl}`, (route) =>
    route.fulfill({ status: 401, json: { code: "AUTHENTICATION_REQUIRED" } })
  );
  await exporter.getByRole("button", { name: "저장본 내보내기 미리보기" }).click();
  await expect(exporter.getByText(/로그인 상태를 확인/)).toBeVisible();
  await page.unroute(`**${svgUrl}`);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**${svgUrl}`, async (route) => {
    await pending;
    await route.abort().catch(() => undefined);
  });
  await exporter.getByRole("button", { name: "저장본 내보내기 미리보기" }).click();
  try {
    await expect(
      exporter.getByText("미리보기를 불러오지 못했습니다. 편집 내용은 유지됩니다. 다시 시도하세요.")
    ).toBeVisible({ timeout: 35_000 });
  } finally {
    release();
  }
  await expect(exporter.getByRole("button", { name: "저장본 내보내기 미리보기" })).toBeEnabled();
  await expect(page).toHaveURL(new RegExp(`/workspace/visual-explanations/${project.id}$`));
  await expect(page.getByLabel("문구", { exact: true })).toHaveValue(
    "UNSAVED export must exclude this"
  );
});
