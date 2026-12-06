import Link from "next/link";
import { notFound } from "next/navigation";
import { getWorkspaceOwner, workspaceServerFetch } from "@/lib/workspace-server";
import { ProjectPublisher } from "../../publisher";
import type { WorkspaceProject } from "../../types";
export default async function PublicationPage({ params }: { params: Promise<{ id: string }> }) {
  const owner = await getWorkspaceOwner();
  const id = (await params).id;
  const response = await workspaceServerFetch(`/api/workspace/projects/${encodeURIComponent(id)}`);
  if (response?.status === 404) notFound();
  if (!owner || !response?.ok)
    return (
      <main>
        <h1>프로젝트 발행 정보를 불러오지 못했습니다</h1>
        <Link href="/workspace/projects">프로젝트 관리</Link>
      </main>
    );
  return (
    <main style={{ maxWidth: 900, margin: "auto", padding: "2rem 1rem" }}>
      <ProjectPublisher owner={owner} initial={(await response.json()) as WorkspaceProject} />
    </main>
  );
}
