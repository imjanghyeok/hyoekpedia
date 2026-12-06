import Link from "next/link";
import { notFound } from "next/navigation";
import { getWorkspaceOwner, workspaceServerFetch } from "@/lib/workspace-server";
import type { WorkspaceReadingPath } from "../../../reading-paths/types";
import { ReadingPathEditor } from "../editor";
export default async function EditPath({ params }: { params: Promise<{ id: string }> }) {
  const owner = await getWorkspaceOwner();
  const { id } = await params;
  const response = await workspaceServerFetch(
    `/api/workspace/reading-paths/${encodeURIComponent(id)}`
  );
  if (response?.status === 404) notFound();
  if (!owner || !response?.ok)
    return (
      <main>
        <h1>경로를 불러올 수 없습니다</h1>
        <Link href="/workspace/reading-paths">목록으로</Link>
      </main>
    );
  return (
    <main style={{ maxWidth: 900, margin: "auto", padding: "2rem 1rem" }}>
      <ReadingPathEditor owner={owner} initial={(await response.json()) as WorkspaceReadingPath} />
    </main>
  );
}
