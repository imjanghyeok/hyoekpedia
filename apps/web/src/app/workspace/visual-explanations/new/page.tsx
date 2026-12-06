import { getWorkspaceOwner } from "@/lib/workspace-server";

import { VisualProjectEditor } from "../visual-project-editor";
import styles from "../visual-explanations.module.css";

export default async function NewVisualExplanationPage() {
  const owner = await getWorkspaceOwner();
  return (
    <main className={styles.main}>
      {owner ? (
        <VisualProjectEditor owner={owner} />
      ) : (
        <p role="alert">Workspace API is unavailable.</p>
      )}
    </main>
  );
}
