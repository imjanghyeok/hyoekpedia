import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

test("readers explore one galaxy until topology grows, with spatial navigation and no filters or date pages", async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
  await login(page);
  const api = page.request,
    owner = await (await api.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  type Document = { id: string; currentRevisionNumber: number; lifecycle: string };
  const documents: Document[] = [];
  const suffix = Date.now();
  const current = async (d: Document): Promise<Document> =>
    (await api.get(`/api/workspace/documents/${d.id}`)).json();
  const command = async (
    d: Document,
    action: string,
    extra: Record<string, unknown> = {}
  ): Promise<Document> => {
    const latest = await current(d);
    const r = await api.post(`/api/workspace/documents/${d.id}/${action}`, {
      headers,
      data: { expectedRevisionNumber: latest.currentRevisionNumber, ...extra },
    });
    expect(r.status()).toBe(200);
    return r.json();
  };
  const anonymous = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  const noJS = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    javaScriptEnabled: false,
  });
  try {
    const baseline = await (
      await anonymous.request.get("/api/public/knowledge-galaxies?overview=true&section=JOURNAL")
    ).json();
    expect(baseline.totalElements).toBeLessThan(201);
    for (let i = 0; i < 201 - baseline.totalElements; i++) {
      const r = await api.post("/api/workspace/documents", {
        headers,
        data: {
          type: "KNOWLEDGE",
          title: `관측 영역 합성 ${i}`,
          articleSection: "JOURNAL",
          summary: "저널 은하의 성장을 검증하는 합성 글",
          contentMarkdown: "## 개념\n별자리 관측 검증입니다.",
          knowledgeMaturity: "SEED",
        },
      });
      expect(r.status()).toBe(201);
      const d = await r.json();
      documents.push(d);
      await command(d, "review");
      await command(d, "publish", { slug: `observation-${suffix}-${i}`, visibility: "PUBLIC" });
    }
    const reader = await anonymous.newPage();
    await reader.goto("/");
    const sky = reader.locator('section[aria-labelledby="sky-title"]');
    const stars = sky.locator("[data-star]");
    await expect(stars).toHaveCount(201);
    await expect(sky.locator("form,input,select")).toHaveCount(0);
    await expect(sky.getByText(/다음 관측 영역|이전 관측 영역|발행 시작일/)).toHaveCount(0);
    const positions = await stars.evaluateAll((nodes) =>
      nodes.map((n) => [n.getAttribute("cx"), n.getAttribute("cy")])
    );
    await sky.getByRole("link", { name: "전체 하늘로", exact: true }).click();
    const map = reader.getByRole("navigation", { name: "전체 하늘의 은하", exact: true });
    await expect(map.getByRole("link")).toHaveCount(1);
    await map.getByRole("link").focus();
    await reader.keyboard.press("Enter");
    await expect(reader).toHaveURL(/galaxy=/);
    await expect(reader.locator("[data-star]")).toHaveCount(201);
    expect(
      await reader
        .locator("[data-star]")
        .evaluateAll((nodes) => nodes.map((n) => [n.getAttribute("cx"), n.getAttribute("cy")]))
    ).toEqual(positions);
    await reader.reload();
    await expect(reader.locator("[data-star]")).toHaveCount(201);
    await reader.goBack();
    await expect(
      reader.getByRole("navigation", { name: "전체 하늘의 은하" }).getByRole("link")
    ).toHaveCount(1);
    const basic = await noJS.newPage();
    await basic.goto("/");
    await expect(basic.locator("[data-star]")).toHaveCount(201);
    await basic.getByRole("link", { name: "전체 하늘로", exact: true }).click();
    await basic.getByRole("navigation", { name: "전체 하늘의 은하" }).getByRole("link").click();
    await expect(basic.locator("[data-star]")).toHaveCount(201);
    await reader.goto("/?galaxy=not-present");
    await expect(
      reader.locator('section[aria-labelledby="sky-title"]').getByRole("status")
    ).toContainText("전체 하늘에서");
    await expect(
      reader.getByRole("navigation", { name: "전체 하늘의 은하" }).getByRole("link")
    ).toHaveCount(1);
    for (let i = 201; i < 251; i++) {
      const r = await api.post("/api/workspace/documents", {
        headers,
        data: {
          type: "KNOWLEDGE",
          title: `성장 합성 ${i}`,
          contentMarkdown: "합성 예시",
          knowledgeMaturity: "SEED",
        },
      });
      expect(r.status()).toBe(201);
      const d = await r.json();
      documents.push(d);
      await command(d, "review");
      await command(d, "publish", { slug: `observation-${suffix}-${i}`, visibility: "PUBLIC" });
    }
    await reader.goto("/");
    const regions = reader.getByRole("navigation", { name: "전체 하늘의 은하" });
    const grown = await (
      await anonymous.request.get("/api/public/knowledge-galaxies?overview=true&section=JOURNAL")
    ).json();
    expect(grown.totalElements).toBe(251);
    expect(grown.galaxies.length).toBeGreaterThan(1);
    await expect(regions.getByRole("link")).toHaveCount(grown.galaxies.length);
    await regions.getByRole("link").first().click();
    await expect(reader.locator("[data-star]")).toHaveCount(grown.galaxies[0].count);
    await reader.getByRole("link", { name: "전체 하늘로", exact: true }).click();
    await reader
      .getByRole("navigation", { name: "전체 하늘의 은하" })
      .getByRole("link")
      .last()
      .click();
    await expect(reader.locator("[data-star]")).toHaveCount(grown.galaxies.at(-1).count);
    await reader.setViewportSize({ width: 390, height: 844 });
    expect(
      await reader.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
    await reader.emulateMedia({ reducedMotion: "reduce" });
    await reader.getByRole("link", { name: "전체 하늘로", exact: true }).click();
    await expect(
      reader.getByRole("navigation", { name: "전체 하늘의 은하" }).getByRole("link")
    ).toHaveCount(grown.galaxies.length);
  } finally {
    for (const d of documents) {
      let latest = await current(d);
      if (latest.lifecycle === "PUBLISHED") latest = await command(latest, "unpublish");
      await command(latest, "archive");
    }
    await anonymous.close();
    await noJS.close();
  }
});
