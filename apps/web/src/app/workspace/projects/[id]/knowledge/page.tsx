import Link from "next/link";
import { notFound } from "next/navigation";
import { getWorkspaceOwner, workspaceServerFetch } from "@/lib/workspace-server";
import { ProjectKnowledgeEditor, type ProjectKnowledge } from "../../knowledge-editor";
export default async function ProjectKnowledgePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const owner = await getWorkspaceOwner();
  const id = (await params).id;
  const response = await workspaceServerFetch(
    `/api/workspace/projects/${encodeURIComponent(id)}/knowledge`
  );
  if (response?.status === 404) notFound();
  if (!owner || !response?.ok)
    return (
      <main>
        <h1>프로젝트 적용 지식를 불러오지 못했습니다</h1>
        <Link href="/workspace/projects">프로젝트 관리</Link>
      </main>
    );
  return (
    <main style={{ maxWidth: 900, margin: "auto", padding: "2rem 1rem" }}>
      <ProjectKnowledgeEditor owner={owner} initial={(await response.json()) as ProjectKnowledge} />
    </main>
  );
}
