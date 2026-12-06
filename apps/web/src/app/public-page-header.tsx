import { PublicLink } from "./public-link";
import styles from "./public-pages.module.css";

export function PublicPageHeader({
  label,
  title,
  description,
  hint,
}: {
  label: string;
  title: string;
  description: string;
  hint?: string;
}) {
  return (
    <header className={styles.hero}>
      <p className={styles.kicker}>{label}</p>
      <h1>{title}</h1>
      <p className={styles.description}>{description}</p>
      {hint && <p className={styles.hint}>{hint}</p>}
    </header>
  );
}

/** Only describes an empty public result, never unpublished owner material. */
export function PublicEmptyState({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className={styles.emptyState} aria-label="콘텐츠 준비 상태">
      <p className={styles.badge}>콘텐츠 준비 중</p>
      <h2>{title}</h2>
      <p>{children}</p>
      <div className={styles.actions}>
        <PublicLink href="/library">공개된 지식 글 읽기 →</PublicLink>
        <PublicLink href="/search">관심 주제 검색</PublicLink>
      </div>
    </section>
  );
}
