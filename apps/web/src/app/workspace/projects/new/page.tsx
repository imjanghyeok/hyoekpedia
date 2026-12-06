import { getWorkspaceOwner } from "@/lib/workspace-server";
import { ProjectEditor } from "../editor";
export default async function NewProject() {
  const owner = await getWorkspaceOwner();
  return (
    <main style={{ maxWidth: 900, margin: "auto", padding: "2rem 1rem" }}>
      {owner ? (
        <ProjectEditor owner={owner} />
      ) : (
        <p role="alert">로그인 상태를 확인할 수 없습니다.</p>
      )}
    </main>
  );
}
