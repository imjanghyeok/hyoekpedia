import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { login } from "./owner-login";

type Article = {
  slug: string;
  title: string;
  summary: string;
  file: string;
  bodySha256: string;
  reviewStatus: string;
  relatedSlugs: string[];
};
const directory = path.resolve(process.cwd(), "../../content/knowledge");
const manifestBytes = readFileSync(path.join(directory, "manifest.json"));
const manifest: {
  schemaVersion: number;
  packageStatus: string;
  publication: { allowed: boolean; approvalKind?: string; approvedOn?: string; evidence?: string };
  articles: Article[];
} = JSON.parse(manifestBytes.toString("utf8"));

// This adapter affects isolated test input only. Hashes cover the original file bytes.
function authoringBody(source: string, title: string) {
  const lines = source.split("\n");
  return lines[0] === `# ${title}` ? lines.slice(1).join("\n").replace(/^\n+/, "") : source;
}

test("all packaged knowledge manuscripts render through real APIs for anonymous mobile readers", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  expect(manifest.schemaVersion).toBe(1);
  expect(["PENDING_REVIEW", "FACT_CHECKED_FOR_OWNER_APPROVED_PUBLICATION"]).toContain(
    manifest.packageStatus
  );
  if (manifest.packageStatus === "PENDING_REVIEW") {
    expect(manifest.publication.allowed).toBe(false);
  } else {
    // Existing #232 approval is evidence, not a permission created by this renderer test.
    expect(manifest.publication.allowed).toBe(true);
    expect(manifest.publication.approvalKind).toBe("OWNER_AUTHORIZATION_CONDITIONAL_ON_FACT_CHECK");
    expect(manifest.publication.approvedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(manifest.publication.evidence).toContain(
      "docs/operations/content-fact-check-2026-10-05.md"
    );
  }
  expect(manifest.articles).toHaveLength(20);
  expect(new Set(manifest.articles.map((article) => article.slug)).size).toBe(20);
  const articles = manifest.articles.map((article) => {
    expect(article.reviewStatus).toBe(manifest.packageStatus);
    expect(article.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect(article.file).toBe(`${article.slug}.md`);
    const bytes = readFileSync(path.join(directory, article.file));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(article.bodySha256);
    return { ...article, body: authoringBody(bytes.toString("utf8"), article.title) };
  });
  await login(page);
  const api = page.context().request;
  const ownerResponse = await api.get("/api/workspace/owner");
  expect(ownerResponse.status()).toBe(200);
  const owner = await ownerResponse.json();
  const headers = { [owner.csrfHeaderName]: owner.csrfToken };
  const published: { id: string; currentRevisionNumber: number }[] = [];
  const anonymous = await browser.newContext({
    baseURL: process.env.REAL_E2E_WEB_URL,
    viewport: { width: 375, height: 812 },
  });
  try {
    expect((await anonymous.request.get("/api/workspace/owner")).status()).toBe(401);
    // Isolated test-owner publication exercises the product; it does not approve these manuscripts.
    for (const article of articles) {
      const created = await api.post("/api/workspace/documents", {
        headers,
        data: {
          type: "KNOWLEDGE",
          title: article.title,
          summary: article.summary,
          contentMarkdown: article.body,
          knowledgeMaturity: "SEED",
        },
      });
      expect(created.status()).toBe(201);
      const draft = await created.json();
      const reviewed = await api.post(`/api/workspace/documents/${draft.id}/review`, {
        headers,
        data: { expectedRevisionNumber: draft.currentRevisionNumber },
      });
      expect(reviewed.status()).toBe(200);
      const review = await reviewed.json();
      const response = await api.post(`/api/workspace/documents/${draft.id}/publish`, {
        headers,
        data: {
          expectedRevisionNumber: review.currentRevisionNumber,
          slug: article.slug,
          visibility: "PUBLIC",
        },
      });
      expect(response.status()).toBe(200);
      published.push(await response.json());
    }
    const reader = await anonymous.newPage();
    for (const article of articles) {
      await test.step(article.slug, async () => {
        const response = await reader.goto(`/knowledge/${article.slug}`);
        expect(response?.status()).toBe(200);
        await expect(reader.locator("article h1")).toHaveCount(1);
        await expect(reader.locator("article h1")).toHaveText(article.title);
        const body = reader.locator("[data-rendering-policy]");
        await expect(body).toHaveAttribute("data-rendering-policy", "commonmark-blog-v3");
        // Headings inside explanatory fenced examples remain code, not article headings.
        const prose = article.body.replace(/^```[^\n]*\n[\s\S]*?^```/gm, "");
        const headings = [...prose.matchAll(/^#{2,6} (.+)$/gm)].map((match) => match[1]);
        expect(await body.locator("h2,h3,h4,h5,h6").allTextContents()).toEqual(headings);
        const codeBlocks = [...article.body.matchAll(/^```[^\n]*\n([\s\S]*?)^```/gm)].map(
          (match) => match[1]
        );
        expect(await body.locator("pre code").allTextContents()).toEqual(codeBlocks);
        await expect(body.locator("script,iframe,img")).toHaveCount(0);
        expect(
          await reader.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
        ).toBe(true);
        const targets = await body
          .locator('a[href^="/knowledge/"]')
          .evaluateAll((elements) => elements.map((element) => element.getAttribute("href")));
        expect([...new Set(targets)].sort()).toEqual(
          article.relatedSlugs.map((slug) => `/knowledge/${slug}`).sort()
        );
        for (const target of targets) {
          const linked = articles.find((candidate) => `/knowledge/${candidate.slug}` === target);
          expect(
            linked,
            `Internal link must target another packaged article: ${target}`
          ).toBeDefined();
          const destination = await reader.goto(target!);
          expect(destination?.status()).toBe(200);
          await expect(reader.locator("article h1")).toHaveText(linked!.title);
        }
      });
    }
  } finally {
    // Attempt every cleanup even if one response fails; the runner also disposes its entire database.
    const results = await Promise.all(
      published.map((document) =>
        api.post(`/api/workspace/documents/${document.id}/unpublish`, {
          headers,
          data: { expectedRevisionNumber: document.currentRevisionNumber },
        })
      )
    );
    await anonymous.close();
    expect(results.map((response) => response.status())).toEqual(published.map(() => 200));
    expect(readFileSync(path.join(directory, "manifest.json"))).toEqual(manifestBytes);
  }
});
