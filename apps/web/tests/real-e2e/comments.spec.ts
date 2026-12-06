import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

const embedOrigin = process.env.GISCUS_EMBED_ORIGIN;
const configured = process.env.REAL_E2E_GISCUS_CONFIGURED === "true" && Boolean(embedOrigin);

test("real comment eligibility follows PUBLIC snapshot and leaves unlisted or revoked articles unembedded", async ({
  page,
  browser,
}) => {
  await login(page);
  const owner = await (await page.request.get("/api/workspace/owner")).json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  async function publish(slug: string, visibility: "PUBLIC" | "UNLISTED") {
    const created = await page.request.post("/api/workspace/documents", {
      headers,
      data: {
        type: "KNOWLEDGE",
        title: slug,
        knowledgeMaturity: "SEED",
        contentMarkdown: "## Comment boundary\n\nSynthetic public explanation.",
      },
    });
    expect(created.status()).toBe(201);
    const document = await created.json();
    const reviewed = await page.request.post(`/api/workspace/documents/${document.id}/review`, {
      headers,
      data: { expectedRevisionNumber: document.currentRevisionNumber },
    });
    expect(reviewed.status()).toBe(200);
    const review = await reviewed.json();
    const published = await page.request.post(`/api/workspace/documents/${document.id}/publish`, {
      headers,
      data: { expectedRevisionNumber: review.currentRevisionNumber, slug, visibility },
    });
    expect(published.status()).toBe(visibility === "PUBLIC" ? 200 : 400);
    return await published.json();
  }
  const published = await publish("comment-public-integration", "PUBLIC");
  await publish("comment-unlisted-integration", "UNLISTED");
  const anonymous = await browser.newContext();
  const reader = await anonymous.newPage();
  // Provider intentionally blocked. Only the application's real identity and rendering boundary are under test.
  await reader.route("https://giscus.app/**", (route) => route.abort());
  const detail = await (
    await anonymous.request.get("/api/public/documents/comment-public-integration")
  ).json();
  expect(detail.commentTerm).toMatch(/^knowledge-[a-f0-9]{64}$/);
  const publicResponse = await reader.goto("/knowledge/comment-public-integration");
  await expect(reader.getByRole("heading", { level: 1 })).toHaveText("comment-public-integration");
  if (configured) {
    expect(publicResponse?.headers()["content-security-policy"]).toContain(
      `frame-src ${embedOrigin}`
    );
    expect(publicResponse?.headers()["content-security-policy"]).not.toContain(
      "giscus.app/client.js"
    );
    const wrapper = await anonymous.request.get(
      `${embedOrigin}/comments/comment-public-integration`
    );
    expect(wrapper.status()).toBe(200);
    expect(await wrapper.text()).toContain(`data-term="${detail.commentTerm}"`);
    expect((await anonymous.request.get(`${embedOrigin}/api/workspace/owner`)).status()).toBe(404);
    const frame = reader.locator('iframe[title="Comments"]');
    await expect(frame).toHaveAttribute(
      "src",
      `${embedOrigin}/comments/comment-public-integration`
    );
    await expect(frame).toHaveAttribute("sandbox", "allow-scripts allow-same-origin");
    await expect(reader.getByText(/If comments are blocked or unavailable/)).toBeVisible();
    const noJs = await browser.newContext({ javaScriptEnabled: false });
    const noJsPage = await noJs.newPage();
    await noJsPage.goto("/knowledge/comment-public-integration");
    await expect(noJsPage.getByRole("heading", { level: 1 })).toHaveText(
      "comment-public-integration"
    );
    await expect(noJsPage.getByText(/Embedded comments require JavaScript/)).toBeVisible();
    await noJs.close();
  } else {
    expect(publicResponse?.headers()["content-security-policy"]).not.toContain("frame-src");
    await expect(reader.getByRole("heading", { name: "Discussion", exact: true })).toHaveCount(0);
  }
  expect(
    (await anonymous.request.get("/api/public/documents/comment-unlisted-integration")).status()
  ).toBe(404);
  if (configured)
    expect(
      (await anonymous.request.get(`${embedOrigin}/comments/comment-unlisted-integration`)).status()
    ).toBe(404);
  const unlistedResponse = await reader.goto("/knowledge/comment-unlisted-integration");
  expect(unlistedResponse?.status()).toBe(404);
  expect(unlistedResponse?.headers()["content-security-policy"]).not.toContain("frame-src");
  expect(await reader.content()).not.toMatch(/knowledge-[a-f0-9]{64}/);
  await expect(reader.locator('script[src*="giscus.app"], iframe[title="Comments"]')).toHaveCount(
    0
  );
  expect(
    (
      await page.request.post(`/api/workspace/documents/${published.id}/unpublish`, {
        headers,
        data: { expectedRevisionNumber: published.currentRevisionNumber },
      })
    ).status()
  ).toBe(200);
  const revokedResponse = await reader.goto("/knowledge/comment-public-integration");
  expect(revokedResponse?.status()).toBe(404);
  expect(revokedResponse?.headers()["content-security-policy"]).not.toContain("frame-src");
  expect(await reader.content()).not.toContain(detail.commentTerm);
  if (configured)
    expect(
      (await anonymous.request.get(`${embedOrigin}/comments/comment-public-integration`)).status()
    ).toBe(404);
  await anonymous.close();
});
