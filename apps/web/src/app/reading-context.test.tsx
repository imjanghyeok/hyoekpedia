import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readingContext, knowledgeHref } from "./reading-context";
import { PublicArticle } from "./knowledge/public-article";
import { publicDocumentMetadata } from "./knowledge/public-metadata";
import type { PublicKnowledgeDocument } from "./public-types";

it.each([
  undefined,
  ["/index"],
  "https://evil.test",
  "//evil.test",
  "/workspace",
  "/library/../workspace",
  "/library%2F..%2Fworkspace",
  "%2Fsearch%3Fq%3Dtest",
  "/search?%74oken=secret",
  "/search?q=one&%71=two",
  "/library/extra",
  "/search?q=one&q=two",
  "/search?q=ok&token=secret",
  "/library?q=secret&token=secret",
  "/search#anchor",
  `/search?q=${"x".repeat(201)}`,
  "/search?q=a%00b",
  `/search?tag=${"x".repeat(49)}`,
])("rejects unsafe or unrelated return context %s", (value) => {
  expect(readingContext(value).href).toBe("/library");
});
it("keeps only supported context with canonical page values", () => {
  expect(readingContext("/search?tag=db&q=%ED%95%9C%EA%B8%80%20%26&page=2")).toEqual({
    href: "/search?q=%ED%95%9C%EA%B8%80+%26&tag=db&page=2",
    label: "Search results",
  });
  expect(readingContext("/index?page=-1").href).toBe("/index");
  expect(readingContext("/index?page=2147483648").href).toBe("/index");
  expect(
    new URL(
      readingContext(`/search?${new URLSearchParams({ q: "한".repeat(200) })}`).href,
      "https://example.test"
    ).searchParams.get("q")
  ).toBe("한".repeat(200));
  expect(readingContext("/library?page=999").href).toBe("/library?page=999");
  expect(
    new URL(
      knowledgeHref("safe", "/search?q=hello&page=1"),
      "https://example.test"
    ).searchParams.get("returnTo")
  ).toBe("/search?q=hello&page=1");
});
it("return context does not change canonical, OG, comment source or related links", () => {
  const document: PublicKnowledgeDocument = {
    title: "Public title",
    slug: "public-title",
    summary: null,
    renderedHtml: "<p>Safe public body</p>",
    renderingPolicyVersion: "test",
    knowledgeMaturity: "SEED",
    indexable: true,
    publishedAt: "2026-09-01T00:00:00Z",
    updatedAt: "2026-09-01T00:00:00Z",
    commentTerm: null,
  };
  const html = renderToStaticMarkup(
    <PublicArticle
      document={document}
      returnTo="/search?q=context-marker&page=1"
      comments={{ source: "https://comments.example.test/comments/public-title" }}
      related={[{ ...document, slug: "other" }]}
    />
  );
  expect(html).toContain('href="/search?q=context-marker&amp;page=1"');
  expect(html).toContain('href="https://comments.example.test/comments/public-title"');
  expect(html).toContain('href="/knowledge/other"');
  expect(publicDocumentMetadata(document).alternates?.canonical).toBe("/knowledge/public-title");
  expect(JSON.stringify(publicDocumentMetadata(document))).not.toContain("context-marker");
});

it("preserves bounded category and keyword on Library/Index return paths", () => {
  for (const path of ["/library", "/index"]) {
    expect(readingContext(path + "?tag=db&q=sql&page=2").href).toBe(path + "?q=sql&tag=db&page=2");
    expect(readingContext(path + "?tag=one&tag=two").href).toBe("/library");
    expect(readingContext(path + "?tag=a%00b").href).toBe("/library");
  }
});

it("retains a bounded Library topic but refuses unrelated or malformed topic return contexts", () => {
  expect(readingContext("/library?topic=web-network&q=dns&page=2").href).toBe(
    "/library?topic=web-network&q=dns&page=2"
  );
  for (const href of [
    "/search?topic=web-network",
    "/index?topic=web-network",
    "/library?topic=a&topic=b",
    "/library?topic=..%2Fprivate",
    `/library?topic=${"a".repeat(81)}`,
  ]) {
    expect(readingContext(href).href).toBe("/library");
  }
});

it("keeps the exact Index result position and keyword, but rejects other fragments", () => {
  const source = "/index?keyword=domain&term=dns&termsPage=2&articlePage=1#term-articles";
  expect(readingContext(source).href).toBe(source);
  expect(
    new URL(knowledgeHref("dns", source), "https://test.invalid").searchParams.get("returnTo")
  ).toBe(source);
  for (const value of [
    "/index?term=dns#other",
    "/library#term-articles",
    "/index#term-articles",
    "/index?term=dns&keyword=a&keyword=b#term-articles",
    "/index?keyword=" + "x".repeat(121),
  ]) {
    expect(readingContext(value).href).toBe("/library");
  }
});

it("uses the published article section only for absent or rejected context", () => {
  for (const value of [
    undefined,
    "/workspace",
    "//evil.test",
    "/search?q=a&q=b",
    "/dictionary?token=secret",
  ])
    expect(readingContext(value, "DICTIONARY")).toEqual({
      href: "/dictionary",
      label: "Dictionary",
    });
  expect(readingContext("/search?q=DNS", "DICTIONARY").href).toBe("/search?q=DNS");
  expect(readingContext("/index?term=dns#term-articles", "DICTIONARY").href).toBe(
    "/index?term=dns#term-articles"
  );
  expect(readingContext(undefined, "JOURNAL").href).toBe("/library");
});

it("preserves Dictionary query and page but rejects duplicate, oversized or injected context", () => {
  expect(readingContext("/dictionary?q=domain+name&page=1")).toEqual({
    href: "/dictionary?q=domain+name&page=1",
    label: "Dictionary",
  });
  for (const value of [
    "/dictionary?q=one&q=two",
    "/dictionary?q=one&token=secret",
    "/dictionary?q=a%00b",
    `/dictionary?q=${"x".repeat(121)}`,
  ]) {
    expect(readingContext(value, "DICTIONARY").href).toBe("/dictionary");
  }
});
