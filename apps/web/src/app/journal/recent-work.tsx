import { PublicLink } from "../public-link";
import { formatPublicDate, type PublicKnowledgeSummary, type PublicPage } from "../public-types";
import type { PublicResult } from "@/lib/public-server";
import styles from "../page.module.css";

type ArticleResult = PublicResult<PublicPage<PublicKnowledgeSummary>>;

export function RecentWork({
  result,
  journals,
}: {
  result: ArticleResult;
  journals: ArticleResult;
}) {
  const latest = result.kind === "ok" ? result.data.items : [];
  const recentJournals = journals.kind === "ok" ? journals.data.items.slice(0, 3) : [];
  const selected = new Map(recentJournals.map((article) => [article.slug, article]));
  for (const article of latest) {
    if (selected.size === 6) break;
    if (!selected.has(article.slug)) selected.set(article.slug, article);
  }
  const activityAt = (article: PublicKnowledgeSummary) => article.updatedAt ?? article.publishedAt;
  const items = [...selected.values()].sort(
    (a, b) => Date.parse(activityAt(b)) - Date.parse(activityAt(a)) || a.slug.localeCompare(b.slug)
  );

  return (
    <section className={styles.recent} aria-labelledby="recent-heading">
      <div className={styles.sectionHead}>
        <p>최근 저널과 사전 업데이트</p>
        <h2 id="recent-heading">최근 작업</h2>
      </div>
      {journals.kind !== "ok" && (
        <p role="status">
          최근 저널을 불러오지 못했습니다. <PublicLink href="/journal">저널 보기</PublicLink>
        </p>
      )}
      {result.kind !== "ok" && (
        <p role={recentJournals.length ? "status" : "alert"}>
          최근 작업을 불러오지 못했습니다. <PublicLink href="/main">다시 시도</PublicLink>
        </p>
      )}
      {items.length > 0 && (
        <ol className={styles.noteList}>
          {items.map((item) => (
            <li key={item.slug}>
              <time dateTime={activityAt(item)}>
                {Date.parse(activityAt(item)) > Date.parse(item.publishedAt)
                  ? "수정 · "
                  : "게시 · "}
                {formatPublicDate(activityAt(item))}
              </time>
              <div>
                <p>
                  {item.articleSection === "DICTIONARY"
                    ? "Dictionary · 개념과 용어"
                    : "Journal · 기술 이야기"}
                </p>
                <h3>
                  <PublicLink href={`/knowledge/${encodeURIComponent(item.slug)}`}>
                    {item.title}
                  </PublicLink>
                </h3>
                {item.summary && <span>{item.summary}</span>}
              </div>
            </li>
          ))}
        </ol>
      )}
      {items.length === 0 && result.kind === "ok" && (
        <div className={styles.empty}>
          <p>아직 공개된 글이 없습니다.</p>
        </div>
      )}
      <p>
        <PublicLink href="/journal">저널 모두 보기</PublicLink> ·{" "}
        <PublicLink href="/dictionary">사전 모두 보기</PublicLink>
      </p>
    </section>
  );
}
