import { PublicShell } from "../../public-shell";
import blogStyles from "../write/write.module.css";
import { notFound } from "next/navigation";

import { getWorkspaceOwner, workspaceServerFetch } from "@/lib/workspace-server";
import styles from "../page.module.css";
import { DocumentEditor } from "./document-editor";
import type { PageResponse, RevisionSummary, WorkspaceDocument } from "./document-types";

export async function DocumentPageContent({
  documentId,
  blogMode = false,
}: {
  documentId: string;
  blogMode?: boolean;
}) {
  const owner = await getWorkspaceOwner();
  if (!owner)
    return (
      <main className={styles.main}>
        <p role="alert">Workspace API is unavailable.</p>
      </main>
    );
  const [documentResponse, revisionsResponse] = await Promise.all([
    workspaceServerFetch(`/api/workspace/documents/${documentId}`),
    workspaceServerFetch(`/api/workspace/documents/${documentId}/revisions?page=0&size=20`),
  ]);
  if (documentResponse?.status === 404) notFound();
  if (!documentResponse?.ok || !revisionsResponse?.ok) {
    return (
      <main className={styles.main}>
        <p role="alert">Document data is unavailable.</p>
      </main>
    );
  }
  const document = (await documentResponse.json()) as WorkspaceDocument;
  const revisions = (await revisionsResponse.json()) as PageResponse<RevisionSummary>;
  const content = (
    <main className={blogMode ? blogStyles.main : styles.main}>
      <DocumentEditor
        owner={owner}
        document={document}
        revisionPage={revisions}
        blogMode={blogMode}
      />
    </main>
  );
  return blogMode ? <PublicShell>{content}</PublicShell> : content;
}
