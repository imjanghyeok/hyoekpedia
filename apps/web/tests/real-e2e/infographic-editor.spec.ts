import { openVisualDetails } from "./visual-authoring";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";
import { technicalSymbols } from "../../src/app/workspace/visual-explanations/technical-symbols";

test("cookie infographic stays editable and owned across saving, reload and safe SVG/PNG export", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  await login(page);
  await page.goto("/workspace/visual-explanations/new");
  await openVisualDetails(page);
  await page.getByRole("button", { name: "쿠키·세션 예제 장면 추가" }).click();
  await openVisualDetails(page);
  await expect(page.getByLabel("문구", { exact: true })).toHaveValue("브라우저");
  await page.getByRole("tab", { name: "속성", exact: true }).click();
  await openVisualDetails(page);
  await page.getByLabel("문구", { exact: true }).fill("ブラウザ · 한글 & <script>");
  await page.getByRole("button", { name: "그림 저장", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/visual-explanations\/[0-9a-f-]+$/);
  await openVisualDetails(page);
  const id = page.url().split("/").at(-1);
  await page.reload();
  await openVisualDetails(page);
  await page.getByRole("button", { name: "장면 2", exact: true }).click();
  await openVisualDetails(page);
  await page
    .getByRole("combobox", { name: "선택 요소", exact: true })
    .selectOption("cookies-1-browser");
  await expect(page.getByLabel("문구", { exact: true })).toHaveValue("ブラウザ · 한글 & <script>");
  await expect(page.getByLabel("표현 유형")).toHaveValue("BROWSER");
  const response = await page.request.get(`/api/workspace/visual-projects/${id}`);
  const saved = await response.json();
  expect(saved.visibility).toBe("PRIVATE");
  expect(saved.scenes).toHaveLength(3); // existing starter is preserved
  expect(saved.scenes[1].elements.map((element: { type: string }) => element.type)).toEqual(
    expect.arrayContaining(["BROWSER", "SERVER", "DATABASE", "COOKIE"])
  );
  const svgUrl = `/api/workspace/visual-projects/${id}/revisions/1/scenes/1/export.svg`;
  const svg = await (await page.request.get(svgUrl)).text();
  for (const symbol of Object.values(technicalSymbols)) expect(svg).toContain(symbol.path);
  expect(svg).toContain("&lt;script&gt;");
  expect(svg).not.toContain("cookies-1-browser");
  expect(svg).not.toContain("<script>");
  const anonymous = await browser.newContext();
  expect((await anonymous.request.get(new URL(svgUrl, page.url()).href)).status()).toBe(401);
  await anonymous.close();
  await page.getByLabel("내보낼 저장 장면").selectOption("1");
  await page.getByRole("button", { name: "저장본 내보내기 미리보기" }).click();
  await expect(page.getByRole("button", { name: "PNG 다운로드", exact: true })).toBeEnabled();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "PNG 다운로드", exact: true }).click();
  const stream = await (await download).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  const bytes = Buffer.concat(chunks);
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(bytes.readUInt32BE(16)).toBe(1080);
  expect(bytes.readUInt32BE(20)).toBe(1920);
  await page.getByLabel("내보낼 저장 장면").selectOption("2");
  await page.getByRole("button", { name: "저장본 내보내기 미리보기" }).click();
  await expect(page.getByRole("button", { name: "PNG 다운로드", exact: true })).toBeEnabled();
  await page
    .locator('img[src*="/scenes/2/export.svg"]')
    .screenshot({ path: "/tmp/kos227-infographic.png" });
  await page.setViewportSize({ width: 375, height: 812 });
  await page
    .getByRole("combobox", { name: "선택 요소", exact: true })
    .selectOption("cookies-1-cookie");
  await page.getByRole("tab", { name: "속성", exact: true }).click();
  await openVisualDetails(page);
  await page.getByLabel("문구", { exact: true }).fill("編集した 식별자");
  await page
    .getByRole("combobox", { name: "출발 요소", exact: true })
    .selectOption("cookies-1-browser");
  await page
    .getByRole("combobox", { name: "도착 요소", exact: true })
    .selectOption("cookies-1-browser");
  await expect(page.getByRole("button", { name: "연결선 추가", exact: true })).toBeDisabled();
  await page
    .getByRole("combobox", { name: "도착 요소", exact: true })
    .selectOption("cookies-1-server");
  await page.getByRole("button", { name: "연결선 추가", exact: true }).click();
  await page
    .getByRole("button", { name: /^(?:Save revision|본문 저장|임시저장|변경 저장)$/, exact: true })
    .click();
  await expect(
    page.getByText(
      /^(?:Saved revision 2\.|그림을 저장했습니다\. \(버전 2\)|본문을 저장했습니다\. \(버전 2\))$/,
      { exact: true }
    )
  ).toBeVisible();
  expect(
    (await (await page.request.get(`/api/workspace/visual-projects/${id}`)).json()).scenes[1]
      .connections
  ).toHaveLength(4);
  await page.getByRole("button", { name: "연결선 삭제", exact: true }).last().click();
  await page
    .getByRole("button", { name: /^(?:Save revision|본문 저장|임시저장|변경 저장)$/, exact: true })
    .click();
  await expect(
    page.getByText(
      /^(?:Saved revision 3\.|그림을 저장했습니다\. \(버전 3\)|본문을 저장했습니다\. \(버전 3\))$/,
      { exact: true }
    )
  ).toBeVisible();
  expect(
    (await (await page.request.get(`/api/workspace/visual-projects/${id}`)).json()).scenes[1]
      .connections
  ).toHaveLength(3);
  await page.screenshot({ path: "/tmp/kos227-infographic-editor.png", fullPage: true });
});
