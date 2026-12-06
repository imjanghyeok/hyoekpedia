import Link from "next/link";
import { RetryRequest } from "../retry-request";
import { getWorkspaceOwner, workspaceServerFetch } from "@/lib/workspace-server";

import styles from "./page.module.css";
import type { PageResponse, WorkspaceDocumentSummary } from "./documents/document-types";
import { WorkspaceDashboard } from "./documents/workspace-dashboard";
import { WorkspaceSession } from "./workspace-session";

export default async function WorkspacePage() {
  const owner = await getWorkspaceOwner();
  const response = owner
    ? await workspaceServerFetch("/api/workspace/documents?archive=ACTIVE&page=0&size=20")
    : undefined;
  let documents: PageResponse<WorkspaceDocumentSummary> | undefined;
  if (response?.ok) {
    try {
      documents = (await response.json()) as PageResponse<WorkspaceDocumentSummary>;
    } catch {
      // Keep transport/JSON failure distinct from a genuinely empty collection.
    }
  }
  if (owner && !documents) {
    return (
      <main className={styles.main}>
        <h1>글 목록을 불러올 수 없습니다</h1>
        <p role="alert">로그인은 유지되어 있습니다. 잠시 후 목록을 다시 불러와 주세요.</p>
        <RetryRequest />
        <p>
          <Link href="/workspace/documents/new">새 글 작성</Link> ·{" "}
          <Link href="/">블로그로 돌아가기</Link>
        </p>
      </main>
    );
  }

  return (
    <main className={styles.main}>
      {owner && documents ? (
        <WorkspaceDashboard owner={owner} initialPage={documents} />
      ) : (
        <WorkspaceSession initialOwner={owner} />
      )}
    </main>
  );
}
