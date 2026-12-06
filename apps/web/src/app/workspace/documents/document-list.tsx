import Link from "next/link";

import { formatUtcTimestamp, type WorkspaceDocumentSummary } from "./document-types";
import styles from "./documents.module.css";

export function DocumentList({ documents }: { documents: WorkspaceDocumentSummary[] }) {
  if (documents.length === 0) {
    return <p className={styles.empty}>이 조건에 맞는 글이 없습니다.</p>;
  }
  return (
    <ul className={styles.documentList}>
      {documents.map((document) => (
        <li key={document.id}>
          <Link href={`/workspace/documents/${document.id}`}>
            <span className={styles.documentTitle}>{document.title || "제목 없는 글"}</span>
            <span className={styles.metadata}>
              {document.type === "KNOWLEDGE" ? "기술 글" : "메모"} ·{" "}
              {
                {
                  CAPTURED: "수집",
                  INBOX: "수집함",
                  DRAFT: "작성 중",
                  REVIEW: "검토 중",
                  PUBLISHED: "게시됨",
                  ARCHIVED: "보관됨",
                }[document.lifecycle]
              }{" "}
              · 버전 {document.currentRevisionNumber}
            </span>
            <span className={styles.metadata}>수정 {formatUtcTimestamp(document.updatedAt)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
