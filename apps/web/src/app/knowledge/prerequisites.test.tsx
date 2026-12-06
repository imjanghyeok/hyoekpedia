import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
vi.mock("../public-shell", () => ({ PublicShell: () => null }));
vi.mock("./reader-content", () => ({ ReaderContent: () => <p>Readable body</p> }));
import { PublicArticle } from "./public-article";
const summary = {
  title: "Safe <script> title",
  slug: "foundation",
  summary: null,
  knowledgeMaturity: "SEED" as const,
  publishedAt: "2026-10-04T00:00:00Z",
  updatedAt: "2026-10-04T00:00:00Z",
};
const document = { ...summary, renderedHtml: "", renderingPolicyVersion: "test", indexable: true };
it("keeps prerequisite, recommendation backlinks and required-by meanings distinct with hard escaped links", () => {
  const html = renderToStaticMarkup(
    <PublicArticle
      document={document}
      prerequisites={[summary]}
      backlinks={{ relatedBy: [summary], requiredBy: [summary] }}
    />
  );
  expect(html).toContain('aria-label="먼저 읽을 지식"');
  expect(html).toContain('aria-label="이 지식을 바탕으로 읽을 글"');
  expect(html).toContain('aria-label="이 글을 참조한 글"');
  expect(html).toContain('href="/knowledge/foundation"');
  expect(html).toContain("Safe &lt;script&gt; title");
});
it("does not show empty discovery sections and leaves body readable when projection fails", () => {
  const empty = renderToStaticMarkup(
    <PublicArticle
      document={document}
      prerequisites={[]}
      backlinks={{ relatedBy: [], requiredBy: [] }}
    />
  );
  expect(empty).not.toContain('aria-label="먼저 읽을 지식"');
  const failed = renderToStaticMarkup(
    <PublicArticle document={document} prerequisitesUnavailable backlinksUnavailable />
  );
  expect(failed).toContain("Readable body");
  expect(failed).toContain("불러오지 못했습니다");
});

it("shows each recommendation once, reserves series neighbours and prerequisites, and folds reference detail", () => {
  const concept = { ...summary, slug: "concept", articleSection: "DICTIONARY" as const };
  const journal = { ...summary, slug: "story", articleSection: "JOURNAL" as const };
  const next = { ...summary, slug: "series-next" };
  const html = renderToStaticMarkup(
    <PublicArticle
      document={document}
      prerequisites={[summary]}
      pathNeighbours={[next.slug]}
      related={[summary, concept, journal, concept, next]}
      backlinks={{ relatedBy: [journal], requiredBy: [concept] }}
    />
  );
  const recommendations = html.split('aria-label="다음 읽기"')[1].split("</section>")[0];
  expect(recommendations.match(/href="\/knowledge\/concept"/g)).toHaveLength(1);
  expect(recommendations.match(/href="\/knowledge\/story"/g)).toHaveLength(1);
  expect(recommendations).not.toContain("series-next");
  expect(recommendations).not.toContain('href="/knowledge/foundation"');
  expect(recommendations).toContain("관련 개념");
  expect(recommendations).toContain("함께 읽을 저널");
  expect(html).toContain("참조 관계 보기 · 2편");
  expect(html).not.toMatch(/<details[^>]* open/);
  expect(html).toContain('aria-label="이 글을 참조한 글"');
});
it("localizes return labels while preserving query and canonical dates", () => {
  const html = renderToStaticMarkup(
    <PublicArticle document={document} returnTo="/search?q=DNS&page=2" />
  );
  expect(html).toContain("검색 결과로 돌아가기");
  expect(html).toContain("/search?q=DNS&amp;page=2");
  expect(html).not.toContain("Return to");
  expect(html).toContain(summary.publishedAt);
});
