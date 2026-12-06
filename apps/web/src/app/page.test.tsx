import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PublicArticle } from "./knowledge/public-article";
import { publicDocumentMetadata } from "./knowledge/public-metadata";
import { PublicKnowledgeList } from "./public-list";
import { formatPublicDate, parsePublicPage, type PublicKnowledgeDocument } from "./public-types";

const document: PublicKnowledgeDocument = {
  title: "Transaction boundaries",
  slug: "transaction-boundaries",
  summary: "How a use-case boundary keeps state consistent.",
  renderedHtml:
    '<h2>Mechanism</h2><p>Commit once. <a href="https://example.com" rel="nofollow noopener noreferrer">Reference</a></p>',
  renderingPolicyVersion: "commonmark-core-v1",
  indexable: true,
  knowledgeMaturity: "VERIFIED",
  publishedAt: "2026-08-10T03:00:00Z",
  updatedAt: "2026-08-12T23:30:00Z",
};

describe("public knowledge experience", () => {
  it("renders only public summary fields in a semantic collection", () => {
    const html = renderToStaticMarkup(
      <PublicKnowledgeList
        page={{
          items: [document],
          page: 0,
          size: 12,
          totalElements: 1,
          totalPages: 1,
        }}
      />
    );

    expect(html).toContain("Published knowledge");
    expect(html).toContain("Transaction boundaries");
    expect(html).toContain("/knowledge/transaction-boundaries");
    expect(html).not.toContain("renderedHtml");
    expect(html).not.toContain("Commit once");
  });

  it("renders the approved HTML under one article h1", () => {
    const html = renderToStaticMarkup(<PublicArticle document={document} />);

    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.indexOf("<h1")).toBeLessThan(html.indexOf("<h2"));
    expect(html).toContain("commonmark-core-v1");
    expect(html).toContain('rel="nofollow noopener noreferrer"');
    expect(html).not.toContain("contentMarkdown");
  });

  it("builds metadata exclusively from the public projection", () => {
    const metadata = publicDocumentMetadata(document);
    const serialized = JSON.stringify(metadata);

    expect(serialized).toContain("Transaction boundaries");
    expect(serialized).toContain("/knowledge/transaction-boundaries");
    expect(serialized).not.toContain("Commit once");
    expect(serialized).not.toContain("PRIVATE-SOURCE-MARKER");
  });

  it("returns generic, no-index metadata when no public projection exists", () => {
    const serialized = JSON.stringify(publicDocumentMetadata(undefined));

    expect(serialized).toContain("Document not found");
    expect(serialized).toContain('"index":false');
    expect(serialized).not.toContain("PRIVATE-SOURCE-MARKER");
  });

  it("marks an unlisted public projection as no-index", () => {
    const serialized = JSON.stringify(publicDocumentMetadata({ ...document, indexable: false }));

    expect(serialized).toContain('"index":false');
    expect(serialized).toContain('"follow":false');
  });

  it("parses pagination defensively and formats dates in UTC", () => {
    expect(parsePublicPage("2")).toBe(2);
    expect(parsePublicPage("-1")).toBe(0);
    expect(parsePublicPage("private")).toBe(0);
    expect(formatPublicDate("2026-08-12T23:30:00-07:00")).toBe("2026. 8. 13.");
  });
});

it("Dictionary direct entry returns to its catalogue without changing article identity or dates", () => {
  const dictionary = { ...document, articleSection: "DICTIONARY" as const };
  const html = renderToStaticMarkup(<PublicArticle document={dictionary} />);
  expect(html).toContain('href="/dictionary"');
  expect(html).toContain("Dictionary · 개념과 용어");
  expect(html).toContain(`dateTime="${document.publishedAt}"`);
  expect(html).toContain(`dateTime="${document.updatedAt}"`);
  expect(publicDocumentMetadata(dictionary).alternates?.canonical).toBe(
    `/knowledge/${document.slug}`
  );
  const fromSearch = renderToStaticMarkup(
    <PublicArticle document={dictionary} returnTo="/search?q=DNS" />
  );
  expect(fromSearch).toContain('href="/search?q=DNS"');
});
