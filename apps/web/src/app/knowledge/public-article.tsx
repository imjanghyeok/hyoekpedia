import { inlineVisualParts } from "./inline-visuals";
import { VisualScenes } from "../visuals/visual-scenes";
import type { PublicVisual } from "../visuals/visual-types";
import { PublicLink as Link } from "../public-link";
import { readingContext } from "../reading-context";
import { PublicComments } from "./public-comments";

import type { PublicKnowledgeDocument, PublicKnowledgeSummary, PublicTag } from "../public-types";
import { formatPublicDate } from "../public-types";
import styles from "./knowledge.module.css";
import { PublicShell } from "../public-shell";
import { ReaderContent } from "./reader-content";

type PublicArticleProps = {
  document: PublicKnowledgeDocument;
  pathContext?: React.ReactNode;
  pathNeighbours?: string[];
  seriesOverview?: React.ReactNode;
  appliedIn?: React.ReactNode;
  visuals?: PublicVisual[];
  visualsUnavailable?: boolean;
  comments?: { source: string };
  returnTo?: string | string[];
  prerequisites?: PublicKnowledgeSummary[];
  prerequisitesUnavailable?: boolean;
  backlinks?: { relatedBy: PublicKnowledgeSummary[]; requiredBy: PublicKnowledgeSummary[] };
  backlinksUnavailable?: boolean;
  tags?: PublicTag[];
  tagsUnavailable?: boolean;
  related?: PublicKnowledgeSummary[];
  relatedUnavailable?: boolean;
};

export function PublicArticle({
  document,
  comments,
  returnTo,
  pathContext,
  pathNeighbours = [],
  seriesOverview,
  appliedIn,
  visuals,
  visualsUnavailable,
  prerequisites,
  prerequisitesUnavailable,
  backlinks,
  backlinksUnavailable,
  tags,
  tagsUnavailable = false,
  related,
  relatedUnavailable = false,
}: PublicArticleProps) {
  const context = readingContext(returnTo, document.articleSection);
  const backLabel =
    (
      {
        Library: "라이브러리로",
        Dictionary: "사전으로",
        Journal: "저널로",
        Index: "색인으로",
        "Search results": "검색 결과로",
      } as Record<string, string>
    )[context.label] ?? "목록으로";
  const shown = new Set([
    document.slug,
    ...pathNeighbours,
    ...(prerequisites ?? []).map((item) => item.slug),
  ]);
  const recommendations = (related ?? []).filter((item) => {
    if (shown.has(item.slug)) return false;
    shown.add(item.slug);
    return true;
  });
  const concepts = recommendations.filter((item) => item.articleSection === "DICTIONARY");
  const journals = recommendations.filter((item) => item.articleSection !== "DICTIONARY");
  const referenceCount = new Set(
    [...(backlinks?.requiredBy ?? []), ...(backlinks?.relatedBy ?? [])].map((item) => item.slug)
  ).size;
  const inlineSlugs = new Set(
    inlineVisualParts(document.renderedHtml, visuals ?? []).flatMap((part) =>
      "visual" in part ? [part.visual.slug] : []
    )
  );
  const remainingVisuals = visuals?.filter((visual) => !inlineSlugs.has(visual.slug));
  return (
    <>
      <PublicShell />
      <main className={`${styles.main} ${styles.reading}`} aria-label="Knowledge article">
        <article className={styles.article}>
          <header className={styles.header}>
            <nav aria-label="읽던 목록">
              <Link href={context.href}>← {backLabel} 돌아가기</Link>
            </nav>

            {seriesOverview}
            <p>
              {document.articleSection === "DICTIONARY"
                ? "Dictionary · 개념과 용어"
                : "Journal · 기술 이야기"}
            </p>
            <h1>{document.title}</h1>
            {tags && tags.length > 0 && (
              <nav aria-label="Article tags" className={styles.tags}>
                {tags.map((tag) => (
                  <Link
                    key={tag.normalizedName}
                    href={`/index?${new URLSearchParams({ term: tag.normalizedName })}#term-articles`}
                  >
                    {tag.displayName}
                  </Link>
                ))}
              </nav>
            )}
            {tagsUnavailable && <p>태그를 잠시 불러올 수 없습니다.</p>}
            <dl className={styles.dates}>
              <div>
                <dt>게시일</dt>
                <dd>
                  <time dateTime={document.publishedAt}>
                    {formatPublicDate(document.publishedAt)}
                  </time>
                </dd>
              </div>
              <div>
                <dt>수정일</dt>
                <dd>
                  <time dateTime={document.updatedAt}>{formatPublicDate(document.updatedAt)}</time>
                </dd>
              </div>
            </dl>
          </header>
          {prerequisitesUnavailable && (
            <p role="status">먼저 읽을 지식을 불러오지 못했습니다. 본문은 계속 읽을 수 있습니다.</p>
          )}
          <KnowledgeConnections title="먼저 읽을 지식" items={prerequisites} />
          <ReaderContent
            html={document.renderedHtml}
            policy={document.renderingPolicyVersion}
            visuals={visuals}
          />
        </article>
        {(visualsUnavailable || Boolean(remainingVisuals?.length)) && (
          <section aria-label="시각 설명" className={styles.article}>
            <h2>시각 설명</h2>
            {visualsUnavailable ? (
              <p role="status">시각 설명을 불러오지 못했습니다. 본문은 계속 읽을 수 있습니다.</p>
            ) : (
              remainingVisuals?.map((visual, index) => (
                <section key={`${visual.slug}:${index}`}>
                  <h3>{visual.title}</h3>
                  <p>{visual.summary}</p>
                  <p>
                    이 글에서 검토한 승인 버전입니다.{" "}
                    <Link href={`/visuals/${visual.slug}`}>그림 보기</Link>
                  </p>
                  <VisualScenes scenes={visual.scenes} />
                </section>
              ))
            )}
          </section>
        )}
        {pathContext}
        {appliedIn}
        {relatedUnavailable && (
          <p role="status" className={styles.connections}>
            함께 읽을 글을 불러오지 못했습니다.
          </p>
        )}
        {recommendations.length > 0 && (
          <section aria-label="다음 읽기" className={styles.nextReading}>
            <KnowledgeConnections title="관련 개념" items={concepts} />
            <KnowledgeConnections title="함께 읽을 저널" items={journals} />
          </section>
        )}
        {(backlinksUnavailable || referenceCount > 0) && (
          <details className={styles.references}>
            <summary>참조 관계 보기{referenceCount > 0 ? ` · ${referenceCount}편` : ""}</summary>
            <p>
              이 글을 먼저 읽도록 안내하거나 관련 글로 연결한 문서입니다. 추천 목록과 겹칠 수
              있습니다.
            </p>
            {backlinksUnavailable && (
              <p role="status">이 글을 참조하는 지식을 불러오지 못했습니다.</p>
            )}
            <KnowledgeConnections
              title="이 지식을 바탕으로 읽을 글"
              items={backlinks?.requiredBy}
            />
            <KnowledgeConnections title="이 글을 참조한 글" items={backlinks?.relatedBy} />
          </details>
        )}
        {comments && <PublicComments {...comments} />}
        <footer className={styles.footer}>
          <p>목록에서 다른 글 찾기</p>
          <Link href={context.href}>← {backLabel} 돌아가기</Link>
        </footer>
      </main>
    </>
  );
}

function KnowledgeConnections({
  title,
  label = title,
  items,
}: {
  title: string;
  label?: string;
  items?: PublicKnowledgeSummary[];
}) {
  if (!items?.length) return null;
  return (
    <nav aria-label={label} className={styles.connections}>
      <h2>{title}</h2>
      <ol className={styles.connectionList}>
        {items.map((item, index) => (
          <li key={item.slug}>
            <Link
              className={styles.connectionLink}
              href={`/knowledge/${encodeURIComponent(item.slug)}`}
              aria-label={item.title}
              aria-describedby={
                item.summary ? `connection-${encodeURIComponent(label)}-${item.slug}` : undefined
              }
            >
              <span className={styles.connectionNumber} aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className={styles.connectionText}>
                <small>{item.articleSection === "DICTIONARY" ? "Dictionary" : "Journal"}</small>
                <span className={styles.connectionTitle}>{item.title}</span>
                {item.summary && (
                  <span
                    className={styles.connectionSummary}
                    id={`connection-${encodeURIComponent(label)}-${item.slug}`}
                  >
                    {item.summary}
                  </span>
                )}
              </span>
              <span className={styles.connectionArrow} aria-hidden="true">
                ↗
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
