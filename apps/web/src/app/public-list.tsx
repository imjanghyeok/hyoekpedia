import { PublicLink as Link } from "./public-link";

import type { PublicKnowledgeSummary, PublicPage } from "./public-types";
import { formatPublicDate } from "./public-types";
import styles from "./page.module.css";

export function PublicKnowledgeList({ page }: { page: PublicPage<PublicKnowledgeSummary> }) {
  return (
    <>
      {page.items.length === 0 ? (
        <div className={styles.empty}>
          <h2>No public documents yet</h2>
          <p>Reviewed knowledge will appear here after publication.</p>
        </div>
      ) : (
        <ul className={styles.knowledgeGrid} aria-label="Published knowledge">
          {page.items.map((document) => (
            <li key={document.slug}>
              <article className={styles.card}>
                <div className={styles.cardMeta}>
                  <span>{document.knowledgeMaturity}</span>
                  <time dateTime={document.updatedAt}>{formatPublicDate(document.updatedAt)}</time>
                </div>
                <h3>
                  <Link href={`/knowledge/${document.slug}`}>{document.title}</Link>
                </h3>
                <p>{document.summary || "A reviewed technical knowledge document."}</p>
                <Link className={styles.readLink} href={`/knowledge/${document.slug}`}>
                  Read document <span aria-hidden="true">→</span>
                </Link>
              </article>
            </li>
          ))}
        </ul>
      )}
      {page.totalPages > 1 && (
        <nav className={styles.pagination} aria-label="Knowledge pages">
          {page.page > 0 ? (
            <Link href={page.page === 1 ? "/" : `/?page=${page.page - 1}`}>← Newer</Link>
          ) : (
            <span aria-hidden="true" />
          )}
          <span>
            Page {page.page + 1} of {page.totalPages}
          </span>
          {page.page + 1 < page.totalPages ? (
            <Link href={`/?page=${page.page + 1}`}>Older →</Link>
          ) : (
            <span aria-hidden="true" />
          )}
        </nav>
      )}
    </>
  );
}
