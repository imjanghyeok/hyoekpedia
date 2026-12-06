import Link from "next/link";
import { getWorkspaceOwner, workspaceServerFetch } from "@/lib/workspace-server";
import type { ProjectPage } from "./types";
export default async function Projects({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await getWorkspaceOwner();
  const raw = (await searchParams).page;
  const page = raw && /^\d{1,6}$/.test(raw) ? Number(raw) : 0;
  const response = await workspaceServerFetch(`/api/workspace/projects?page=${page}&size=20`);
  if (!response?.ok)
    return (
      <main>
        <h1>프로젝트 목록을 불러올 수 없습니다</h1>
        <Link href="/workspace">Workspace</Link>
      </main>
    );
  const data = (await response.json()) as ProjectPage;
  return (
    <main style={{ maxWidth: 900, margin: "auto", padding: "2rem 1rem" }}>
      <h1>프로젝트 관리</h1>
      <Link href="/workspace/projects/new">새 프로젝트</Link>
      <ul>
        {data.items.map((project) => (
          <li key={project.id}>
            <Link href={`/workspace/projects/${project.id}`}>{project.name}</Link> ·{" "}
            {project.archived
              ? "보관됨"
              : project.visibility === "PRIVATE"
                ? "비공개"
                : "공개 검토 대상"}
            <p>{project.summary}</p>
          </li>
        ))}
      </ul>
      {!data.items.length && <p>등록한 프로젝트가 없습니다.</p>}
      <nav>
        {page > 0 && <Link href={`/workspace/projects?page=${page - 1}`}>이전 페이지</Link>}{" "}
        {page + 1 < data.totalPages && (
          <Link href={`/workspace/projects?page=${page + 1}`}>다음 페이지</Link>
        )}
      </nav>
      <Link href="/workspace">Workspace</Link>
    </main>
  );
}
