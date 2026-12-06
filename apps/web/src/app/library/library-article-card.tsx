import { PublicLink } from "../public-link";
import { knowledgeHref } from "../reading-context";
import type { PublicKnowledgeSummary } from "../public-types";
import styles from "./catalogue.module.css";
export function LibraryArticleCard({
  document,
  returnTo,
}: {
  document: PublicKnowledgeSummary;
  returnTo: string;
}) {
  return (
    <article className={styles.articleCard}>
      <h3>
        <PublicLink href={knowledgeHref(document.slug, returnTo)}>{document.title}</PublicLink>
      </h3>
      {document.summary && <p>{document.summary}</p>}
      <small>{document.articleSection === "DICTIONARY" ? "Dictionary" : "Journal"}</small>
      <time dateTime={document.publishedAt}>
        {new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "UTC" }).format(
          new Date(document.publishedAt)
        )}
      </time>
    </article>
  );
}
