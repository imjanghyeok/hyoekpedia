import Link from "next/link";
import { getWorkspaceOwner, workspaceServerFetch } from "@/lib/workspace-server";
import type { ReadingPage, WorkspaceReadingPath } from "../../reading-paths/types";
export default async function ManagePaths({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await getWorkspaceOwner();
  const raw = (await searchParams).page;
  const page = raw && /^\d{1,6}$/.test(raw) ? Number(raw) : 0;
  const response = await workspaceServerFetch(`/api/workspace/reading-paths?page=${page}&size=20`);
  if (!response?.ok)
    return (
      <main>
        <h1>읽기 경로를 불러올 수 없습니다</h1>
        <Link href="/workspace">Workspace</Link>
      </main>
    );
  const data = (await response.json()) as ReadingPage<WorkspaceReadingPath>;
  return (
    <main style={{ maxWidth: 900, margin: "auto", padding: "2rem 1rem" }}>
      <h1>읽기 경로 관리</h1>
      <Link href="/workspace/reading-paths/new">새 읽기 경로</Link>
      <ul>
        {data.items.map((path) => (
          <li key={path.id}>
            <Link href={`/workspace/reading-paths/${path.id}`}>{path.title}</Link> ·{" "}
            {path.archived ? "보관됨" : path.publicEligible ? "공개" : "공개 글 없음"}
          </li>
        ))}
      </ul>
      {!data.items.length && <p>읽기 경로가 없습니다.</p>}
      <nav>
        {page > 0 && <Link href={`/workspace/reading-paths?page=${page - 1}`}>이전</Link>}{" "}
        {page + 1 < data.totalPages && (
          <Link href={`/workspace/reading-paths?page=${page + 1}`}>다음</Link>
        )}
      </nav>
      <Link href="/workspace">Workspace</Link>
    </main>
  );
}
