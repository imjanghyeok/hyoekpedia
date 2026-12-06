import { DocumentEditor } from "../documents/document-editor";
import { getWorkspaceOwner } from "@/lib/workspace-server";
import { PublicShell } from "../../public-shell";
import styles from "./write.module.css";

export default async function BlogWritePage() {
  const owner = await getWorkspaceOwner();
  return (
    <PublicShell>
      <main className={styles.main}>
        {owner ? (
          <DocumentEditor owner={owner} blogMode />
        ) : (
          <p role="alert">작성 화면을 불러오지 못했습니다. 로그인 상태를 확인해 주세요.</p>
        )}
      </main>
    </PublicShell>
  );
}
