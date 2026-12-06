import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

test("real homepage uses published graph relations and hides private and unreviewed metadata", async ({
  page,
  browser,
}) => {
  await login(page);
  const api = page.request,
    owner = await (await api.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const ids: string[] = [];
  const suffix = Date.now().toString();
  const publish = async (title: string, slug: string) => {
    const created = await api.post("/api/workspace/documents", {
      headers,
      data: {
        type: "KNOWLEDGE",
        title,
        summary: "실제 통합 테스트 지식",
        contentMarkdown: "## 개념\n관계를 검증하는 합성 원고입니다.",
        knowledgeMaturity: "SEED",
      },
    });
    expect(created.status()).toBe(201);
    const draft = await created.json();
    ids.push(draft.id);
    const review = await api.post(`/api/workspace/documents/${draft.id}/review`, {
      headers,
      data: { expectedRevisionNumber: draft.currentRevisionNumber },
    });
    expect(review.status()).toBe(200);
    const reviewed = await review.json();
    const result = await api.post(`/api/workspace/documents/${draft.id}/publish`, {
      headers,
      data: { expectedRevisionNumber: reviewed.currentRevisionNumber, slug, visibility: "PUBLIC" },
    });
    expect(result.status()).toBe(200);
    return result.json();
  };
  const anonymous = await browser.newContext({ baseURL: process.env.REAL_E2E_WEB_URL });
  try {
    const first = await publish("별자리의 첫 지식", `sky-first-${suffix}`),
      second = await publish("별자리의 다음 지식", `sky-next-${suffix}`);
    const relation = await api.put(`/api/workspace/documents/${first.id}/related`, {
      headers,
      data: { expectedRevisionNumber: first.currentRevisionNumber, targetDocumentIds: [second.id] },
    });
    expect(relation.status()).toBe(200);
    const linked = await relation.json();
    const review = await api.post(`/api/workspace/documents/${first.id}/review`, {
      headers,
      data: { expectedRevisionNumber: linked.document.currentRevisionNumber },
    });
    const reviewed = await review.json();
    const republished = await api.post(`/api/workspace/documents/${first.id}/publish`, {
      headers,
      data: {
        expectedRevisionNumber: reviewed.currentRevisionNumber,
        slug: first.slug,
        visibility: "PUBLIC",
      },
    });
    expect(republished.status()).toBe(200);
    const current = await republished.json();
    const edited = await api.put(`/api/workspace/documents/${first.id}`, {
      headers,
      data: {
        expectedRevisionNumber: current.currentRevisionNumber,
        title: "CONSTELLATION_UNREVIEWED_MARKER",
        contentMarkdown: "Private working body",
        lifecycle: "PUBLISHED",
        knowledgeMaturity: "SEED",
      },
    });
    expect(edited.status()).toBe(200);
    const privateDoc = await api.post("/api/workspace/documents", {
      headers,
      data: {
        type: "KNOWLEDGE",
        title: "CONSTELLATION_PRIVATE_MARKER",
        contentMarkdown: "Private body",
        knowledgeMaturity: "SEED",
      },
    });
    ids.push((await privateDoc.json()).id);
    const graphResponse = await anonymous.request.get(
      "/api/public/knowledge-graph?section=JOURNAL"
    );
    expect(graphResponse.status()).toBe(200);
    const graph = await graphResponse.json();
    expect(graph.nodes.find((n: { slug: string }) => n.slug === first.slug).title).toBe(
      "별자리의 첫 지식"
    );
    expect(graph.edges).toContainEqual({
      source: first.slug,
      target: second.slug,
      kind: "RELATED",
    });
    const reader = await anonymous.newPage();
    await reader.goto("/");
    await expect(reader.locator('canvas[data-ready="true"]')).toBeVisible();
    const staticSky = reader.getByRole("img", { name: "공개 지식의 우주", includeHidden: true });
    await expect(staticSky.locator("[data-observer], [data-observation-rays]")).toHaveCount(0);
    const drawn =
      (
        await staticSky
          .locator("[data-knowledge-edges]")
          .evaluateAll((paths) => paths.map((path) => path.getAttribute("d") ?? "").join(" "))
      ).match(/M/g) ?? [];
    expect(drawn.length).toBeLessThanOrEqual(graph.edges.length);
    await expect(staticSky.locator("[data-star]")).toHaveCount(graph.nodes.length);
    const initialStarPositions = await staticSky
      .locator("[data-star]")
      .evaluateAll((stars) => stars.map((s) => [s.getAttribute("cx"), s.getAttribute("cy")]));
    expect(await reader.content()).not.toContain("CONSTELLATION_PRIVATE_MARKER");
    expect(await reader.content()).not.toContain("CONSTELLATION_UNREVIEWED_MARKER");
    await reader.locator("details[data-sky-links] summary").click();
    await reader
      .locator("details[data-sky-links]")
      .getByRole("button", { name: "관측: 별자리의 첫 지식", exact: true })
      .click();
    await expect(reader.locator("h2[aria-live] a")).toHaveAttribute(
      "href",
      `/knowledge/${first.slug}`
    );
    expect(
      await staticSky
        .locator("[data-star]")
        .evaluateAll((stars) => stars.map((s) => [s.getAttribute("cx"), s.getAttribute("cy")]))
    ).toEqual(initialStarPositions);
    const relatedToggle = reader.locator("details[data-sky-related]");
    await expect(relatedToggle).not.toHaveAttribute("open", "");
    await expect(
      relatedToggle.getByRole("link", { name: "별자리의 다음 지식", exact: true })
    ).not.toBeVisible();
    await relatedToggle.locator("summary").focus();
    await reader.keyboard.press("Enter");
    await expect(relatedToggle).toHaveAttribute("open", "");
    await expect(
      reader
        .getByLabel("선택한 글의 연결")
        .getByRole("link", { name: "별자리의 다음 지식", exact: true })
    ).toHaveAttribute("href", `/knowledge/${second.slug}`);
    await reader.locator("h2[aria-live] a").click();
    await expect(reader.locator("article h1")).toHaveText("별자리의 첫 지식");
  } finally {
    for (const id of ids) {
      const response = await api.get(`/api/workspace/documents/${id}`);
      let document = await response.json();
      if (document.lifecycle === "PUBLISHED") {
        const unpublish = await api.post(`/api/workspace/documents/${id}/unpublish`, {
          headers,
          data: { expectedRevisionNumber: document.currentRevisionNumber },
        });
        expect(unpublish.status()).toBe(200);
        document = await unpublish.json();
      }
      const archived = await api.post(`/api/workspace/documents/${id}/archive`, {
        headers,
        data: { expectedRevisionNumber: document.currentRevisionNumber },
      });
      expect(archived.status()).toBe(200);
    }
    await anonymous.close();
  }
});
