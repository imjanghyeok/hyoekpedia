import { expect, test } from "@playwright/test";
import { expandWritingSettings, login } from "./owner-login";

test("saved links and tags generate connections and manual removal survives analysis and private edits", async ({
  page,
  browser,
}) => {
  await login(page);
  const api = page.request,
    owner = await (await api.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  type Document = { id: string; slug?: string; currentRevisionNumber: number; lifecycle: string };
  const documents: Document[] = [];
  const current = async (d: Document): Promise<Document> =>
    (await api.get(`/api/workspace/documents/${d.id}`)).json();
  const create = async (title: string, contentMarkdown: string): Promise<Document> => {
    const r = await api.post("/api/workspace/documents", {
      headers,
      data: {
        type: "KNOWLEDGE",
        title,
        contentMarkdown,
        summary: "자동 연결 합성 검증",
        knowledgeMaturity: "SEED",
      },
    });
    expect(r.status()).toBe(201);
    const d = await r.json();
    documents.push(d);
    return d;
  };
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
  const publish = async (d: Document, slug: string) => {
    await command(d, "review");
    return command(d, "publish", { slug, visibility: "PUBLIC" });
  };
  const tag = async (d: Document) => {
    const latest = await current(d);
    const r = await api.put(`/api/workspace/documents/${d.id}/tags`, {
      headers,
      data: { expectedRevisionNumber: latest.currentRevisionNumber, tags: ["자동연결전용태그"] },
    });
    expect(r.status()).toBe(200);
  };
  const related = async (d: Document, published = false) => {
    const r = await api.get(
      published
        ? `/api/public/documents/${d.slug}/related`
        : `/api/workspace/documents/${d.id}/related`
    );
    expect(r.status()).toBe(200);
    const json = await r.json();
    return (published ? json : json.relatedDocuments) as { slug: string }[];
  };
  const suffix = Date.now(),
    anonymous = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  try {
    const a = await publish(
      await create("자동 연결 링크 대상", "## A\n합성 본문"),
      `autolink-a-${suffix}`
    );
    let b = await create("자동 연결 태그 대상", "## B\n합성 본문");
    await tag(b);
    b = await publish(b, `autolink-b-${suffix}`);
    let source = await create("자동 연결 출발 글", `## 연결\n[첫 글](/knowledge/${a.slug})`);
    await tag(source);
    await expect
      .poll(async () => (await related(source)).map((d) => d.slug), { timeout: 15000 })
      .toEqual([a.slug, b.slug]);
    source = await publish(source, `autolink-source-${suffix}`);
    await expect
      .poll(async () => (await related(source, true)).map((d) => d.slug), { timeout: 15000 })
      .toEqual([a.slug, b.slug]);
    const graph = await (await anonymous.request.get("/api/public/knowledge-graph")).json();
    expect(graph.edges).toContainEqual({ source: source.slug, target: a.slug, kind: "RELATED" });
    await page.goto(`/workspace/documents/${source.id}`);
    await expandWritingSettings(page);
    await expect(page.getByRole("region", { name: "자동 연결 상태", exact: true })).toBeVisible();
    await page.getByLabel(/^(?:Markdown|본문)/).fill("## 미저장 원고를 유지합니다");
    await page
      .getByRole("button", { name: "Remove related 자동 연결 링크 대상", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "정리된 연결 목록 불러오기", exact: true })
    ).toBeDisabled();
    await page.getByRole("button", { name: "Save related links", exact: true }).click();
    await expect(page.getByText(/Related links saved\./)).toBeVisible();
    await expect(page.getByLabel(/^(?:Markdown|본문)/)).toHaveValue("## 미저장 원고를 유지합니다");
    await page.getByRole("button", { name: "연결 다시 분석", exact: true }).click();
    await expect
      .poll(async () => (await related(source)).map((d) => d.slug), { timeout: 15000 })
      .toEqual([b.slug]);
    expect((await related(source, true)).map((d) => d.slug)).toEqual([a.slug, b.slug]);
    source = await publish(source, source.slug!);
    await expect
      .poll(async () => (await related(source, true)).map((d) => d.slug), { timeout: 15000 })
      .toEqual([b.slug]);
    const latest = await current(source);
    const edited = await api.put(`/api/workspace/documents/${source.id}`, {
      headers,
      data: {
        expectedRevisionNumber: latest.currentRevisionNumber,
        title: "AUTO_PRIVATE_TITLE",
        contentMarkdown: "Private working body",
        lifecycle: "PUBLISHED",
        knowledgeMaturity: "SEED",
      },
    });
    expect(edited.status()).toBe(200);
    expect((await api.post("/api/workspace/connections/backfill", { headers })).status()).toBe(202);
    await expect
      .poll(async () => (await related(source, true)).map((d) => d.slug), { timeout: 15000 })
      .toEqual([b.slug]);
    expect(await (await anonymous.request.get("/api/public/knowledge-graph")).text()).not.toContain(
      "AUTO_PRIVATE_TITLE"
    );
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
  } finally {
    await page.close();
    for (const d of documents) {
      let latest = await current(d);
      if (latest.lifecycle === "PUBLISHED") latest = await command(latest, "unpublish");
      await command(latest, "archive");
    }
    await anonymous.close();
  }
});
