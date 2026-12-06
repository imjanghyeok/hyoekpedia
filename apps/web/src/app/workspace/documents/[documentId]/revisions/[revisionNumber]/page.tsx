import { notFound } from "next/navigation";

import { getWorkspaceOwner, workspaceServerFetch } from "@/lib/workspace-server";
import styles from "../../../../page.module.css";
import documentStyles from "../../../documents.module.css";
import {
  formatUtcTimestamp,
  type DocumentRevision,
  type WorkspaceDocument,
} from "../../../document-types";
import { RestoreRevision } from "../../../restore-revision";

export default async function RevisionPage({
  params,
}: {
  params: Promise<{ documentId: string; revisionNumber: string }>;
}) {
  const { documentId, revisionNumber } = await params;
  const owner = await getWorkspaceOwner();
  if (!owner)
    return (
      <main className={styles.main}>
        <p role="alert">관리 서버에 연결하지 못했습니다.</p>
      </main>
    );
  const documentApi = `/api/workspace/documents/${encodeURIComponent(documentId)}`;
  const [response, currentResponse] = await Promise.all([
    workspaceServerFetch(`${documentApi}/revisions/${encodeURIComponent(revisionNumber)}`),
    workspaceServerFetch(documentApi),
  ]);
  if (response?.status === 404) notFound();
  if (!response?.ok)
    return (
      <main className={styles.main}>
        <p role="alert">이 버전을 불러오지 못했습니다.</p>
      </main>
    );
  const revision = (await response.json()) as DocumentRevision;
  const current = currentResponse?.ok
    ? ((await currentResponse.json()) as WorkspaceDocument)
    : undefined;
  return (
    <main className={styles.main}>
      <article className={documentStyles.revision}>
        <a className={documentStyles.backLink} href={`/workspace/documents/${documentId}`}>
          ← 글 편집으로 돌아가기
        </a>
        <header>
          <p className={documentStyles.eyebrow}>글 수정 이력</p>
          <h1>
            버전 {revision.revisionNumber}: {revision.title || "제목 없음"}
          </h1>
        </header>
        <p>
          {revision.changeReason || "변경 이유를 입력하지 않음"} ·{" "}
          {formatUtcTimestamp(revision.createdAt)}
        </p>
        {current?.type === "KNOWLEDGE" && current.lifecycle !== "ARCHIVED" && (
          <RestoreRevision
            documentId={documentId}
            revisionNumber={revision.revisionNumber}
            expectedRevisionNumber={current.currentRevisionNumber}
            csrfHeaderName={owner.csrfHeaderName}
            csrfToken={owner.csrfToken}
            published={current.lifecycle === "PUBLISHED" && current.visibility === "PUBLIC"}
          />
        )}
        {revision.summary && (
          <section>
            <h2>요약</h2>
            <p>{revision.summary}</p>
          </section>
        )}
        <section>
          <h2>저장된 본문</h2>
          <pre>{revision.contentMarkdown}</pre>
        </section>
      </article>
    </main>
  );
}
