import { PublicLink as Link } from "./public-link";

import { knowledgeHref } from "./reading-context";
import type { PublicKnowledgeSummary } from "./public-types";
import { formatPublicDate } from "./public-types";
import styles from "./book-cover.module.css";

export function BookCover({
  document,
  priority = false,
  returnTo,
}: {
  document: PublicKnowledgeSummary;
  number: number;
  priority?: boolean;
  returnTo?: string;
}) {
  const tone = document.knowledgeMaturity.toLowerCase();
  return (
    <article className={`${styles.book} ${styles[tone]}`}>
      <h3>
        <Link href={knowledgeHref(document.slug, returnTo)}>{document.title}</Link>
      </h3>
      <p className={styles.description}>
        {document.summary ?? "기술의 개념과 동작 원리를 다룬 글입니다."}
      </p>
      <time dateTime={document.publishedAt}>{formatPublicDate(document.publishedAt)}</time>
      {priority && <span className={styles.featured}>최근</span>}
    </article>
  );
}
