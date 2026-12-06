import Link from "next/link";

import { getWorkspaceOwner, workspaceServerFetch } from "@/lib/workspace-server";

import styles from "./visual-explanations.module.css";
import type { PageResponse, WorkspaceVisualProjectSummary } from "./visual-project-types";

export default async function VisualExplanationsPage() {
  const owner = await getWorkspaceOwner();
  const response = owner
    ? await workspaceServerFetch("/api/workspace/visual-projects?page=0&size=20")
    : undefined;
  const projects = response?.ok
    ? ((await response.json()) as PageResponse<WorkspaceVisualProjectSummary>)
    : undefined;

  return (
    <main className={styles.main}>
      {!owner || !projects ? (
        <p role="alert">Visual project data is unavailable.</p>
      ) : (
        <section className={styles.projectList} aria-labelledby="visual-projects-heading">
          <header className={styles.editorHeader}>
            <div>
              <p className={styles.eyebrow}>Private Workspace · {owner.login}</p>
              <h1 id="visual-projects-heading">Visual explanations</h1>
              <p>
                Create structured, editable 1080 × 1920 scenes. Projects stay private to the owner.
              </p>
            </div>
            <Link className={styles.primaryAction} href="/workspace/visual-explanations/new">
              Create visual explanation
            </Link>
          </header>
          {projects.items.length === 0 ? (
            <div className={styles.empty}>
              <h2>No visual projects yet</h2>
              <p>
                Start with a browser, DNS resolver, and server scene, then edit it before saving.
              </p>
            </div>
          ) : (
            <ul className={styles.projectItems}>
              {projects.items.map((project) => (
                <li key={project.id}>
                  <Link href={`/workspace/visual-explanations/${project.id}`}>
                    <strong>Visual project</strong>
                    <span>
                      Revision {project.currentRevisionNumber} · {project.lifecycle} ·{" "}
                      {project.visibility}
                    </span>
                    <span>Updated {new Date(project.updatedAt).toLocaleString()}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}
