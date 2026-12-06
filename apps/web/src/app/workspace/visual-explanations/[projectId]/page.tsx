import { notFound } from "next/navigation";

import { getWorkspaceOwner, workspaceServerFetch } from "@/lib/workspace-server";

import { VisualProjectEditor } from "../visual-project-editor";
import styles from "../visual-explanations.module.css";
import type { WorkspaceVisualProject } from "../visual-project-types";

export default async function VisualExplanationPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const owner = await getWorkspaceOwner();
  if (!owner)
    return (
      <main className={styles.main}>
        <p role="alert">Workspace API is unavailable.</p>
      </main>
    );
  const response = await workspaceServerFetch(`/api/workspace/visual-projects/${projectId}`);
  if (response?.status === 404) notFound();
  if (!response?.ok)
    return (
      <main className={styles.main}>
        <p role="alert">Visual project data is unavailable.</p>
      </main>
    );
  const project = (await response.json()) as WorkspaceVisualProject;
  return (
    <main className={styles.main}>
      <VisualProjectEditor owner={owner} project={project} />
    </main>
  );
}
