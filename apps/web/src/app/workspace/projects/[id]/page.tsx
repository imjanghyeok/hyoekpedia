import Link from "next/link";
import { notFound } from "next/navigation";
import { getWorkspaceOwner, workspaceServerFetch } from "@/lib/workspace-server";
import type { WorkspaceProject } from "../types";
import { ProjectEditor } from "../editor";
export default async function EditProject({ params }: { params: Promise<{ id: string }> }) {
  const owner = await getWorkspaceOwner();
  const response = await workspaceServerFetch(
    `/api/workspace/projects/${encodeURIComponent((await params).id)}`
  );
  if (response?.status === 404) notFound();
  if (!owner || !response?.ok)
    return (
      <main>
        <h1>프로젝트를 불러올 수 없습니다</h1>
        <Link href="/workspace/projects">관리 목록</Link>
      </main>
    );
  return (
    <main style={{ maxWidth: 900, margin: "auto", padding: "2rem 1rem" }}>
      <ProjectEditor owner={owner} initial={(await response.json()) as WorkspaceProject} />
    </main>
  );
}
