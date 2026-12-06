import { ShowcaseView } from "./showcase";
import { PublicLink } from "../public-link";
import type { PublicProject } from "./types";
import styles from "./projects.module.css";
export function ProjectView({ project }: { project: PublicProject }) {
  if (project.showcase) return <ShowcaseView project={project} />;
  return (
    <article className={styles.project}>
      <header>
        <h1>{project.name}</h1>
        <p>{project.summary}</p>
      </header>
      <section aria-label="역할과 기간">
        <h2>맡은 역할</h2>
        <p>{project.roleDescription}</p>
        {project.periodStart && (
          <p>
            {project.periodStart} — {project.periodEnd ?? "진행 중"}
          </p>
        )}
        {project.repositoryUrl && (
          <p>
            <a href={project.repositoryUrl} rel="noopener noreferrer" referrerPolicy="no-referrer">
              프로젝트 저장소 ↗
            </a>
          </p>
        )}
      </section>
      {project.knowledge.length > 0 && (
        <section aria-label="프로젝트에서 적용한 지식">
          <h2>적용한 지식</h2>
          <ul>
            {project.knowledge.map((reference) => (
              <li key={reference.url}>
                <PublicLink href={reference.url}>{reference.title}</PublicLink>
              </li>
            ))}
          </ul>
        </section>
      )}
      {project.publishedAt && (
        <p>
          공개일 <time dateTime={project.publishedAt}>{project.publishedAt.slice(0, 10)}</time> ·
          갱신일 <time dateTime={project.updatedAt}>{project.updatedAt.slice(0, 10)}</time>
        </p>
      )}
    </article>
  );
}
