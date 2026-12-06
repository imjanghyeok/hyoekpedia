import { getPublicKnowledgePage } from "@/lib/public-server";
import { PublicLink } from "./public-link";
import { dailyWordSlot } from "./daily-word-selection";
import styles from "./page.module.css";

function WordUnavailable({ empty = false }: { empty?: boolean } = {}) {
  return (
    <section className={styles.dailyWord} aria-labelledby="daily-word-heading">
      <div>
        <h2 id="daily-word-heading" className={styles.wordLabel}>
          오늘의 단어
        </h2>
        <p role="status" className={styles.wordSummary}>
          {empty
            ? "공개된 사전 글을 준비하고 있습니다."
            : "오늘의 단어를 불러오지 못했습니다. 잠시 후 새로고침해 주세요."}
        </p>
      </div>
      <div className={styles.wordMeta}>
        <PublicLink href="/dictionary">Dictionary 전체 보기 →</PublicLink>
      </div>
    </section>
  );
}

export async function DailyWord({ now = new Date() }: { now?: Date } = {}) {
  const first = await getPublicKnowledgePage(0, 60, undefined, undefined, "DICTIONARY");
  if (first.kind !== "ok") return <WordUnavailable />;
  const slot = dailyWordSlot(first.data.totalElements, first.data.size, now);
  if (!slot) return <WordUnavailable empty={first.data.totalElements === 0} />;
  const selected =
    slot.page === 0
      ? first
      : await getPublicKnowledgePage(slot.page, 60, undefined, undefined, "DICTIONARY");
  if (
    selected.kind !== "ok" ||
    selected.data.totalElements !== first.data.totalElements ||
    selected.data.size !== first.data.size ||
    selected.data.page !== slot.page
  )
    return <WordUnavailable />;
  const word = selected.data.items[slot.offset];
  if (!word || word.articleSection !== "DICTIONARY" || !word.title || !word.slug)
    return <WordUnavailable />;
  const href = `/knowledge/${encodeURIComponent(word.slug)}`;
  return (
    <section className={styles.dailyWord} aria-labelledby="daily-word-heading">
      <div>
        <h2 id="daily-word-heading" className={styles.wordLabel}>
          오늘의 단어
        </h2>
        <PublicLink className={styles.wordTitle} href={href}>
          {word.title}
        </PublicLink>
        {word.summary && <p className={styles.wordSummary}>{word.summary}</p>}
      </div>
      <div className={styles.wordMeta}>
        <time dateTime={slot.date}>{slot.date.replaceAll("-", ".")}</time>
        <PublicLink href={href}>자세히 보기 ↗</PublicLink>
        <PublicLink href="/dictionary">Dictionary 전체 보기 →</PublicLink>
      </div>
    </section>
  );
}
