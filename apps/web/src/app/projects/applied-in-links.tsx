import { PublicLink } from "../public-link";
import { publicAppliedIn } from "./server";
export async function AppliedInLinks({ articleSlug }: { articleSlug: string }) {
  const result = await publicAppliedIn(articleSlug);
  if (result.kind === "not-found" || (result.kind === "ok" && result.data.length === 0))
    return null;
  if (result.kind === "unavailable")
    return (
      <aside aria-label="적용 프로젝트 안내">
        <p>적용 프로젝트 연결을 불러오지 못했습니다. 잠시 후 다시 확인해 주세요.</p>
      </aside>
    );
  return (
    <section aria-label="이 지식을 적용한 프로젝트">
      <h2>적용한 프로젝트</h2>
      <p>작성자가 연결한 적용 사례입니다. 연결 자체가 성과 검증을 뜻하지 않습니다.</p>
      <ul>
        {result.data.map((project) => (
          <li key={project.slug}>
            <PublicLink href={`/projects/${encodeURIComponent(project.slug)}`}>
              {project.name}
            </PublicLink>
            <p>{project.summary}</p>
            <p>역할: {project.roleDescription}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
