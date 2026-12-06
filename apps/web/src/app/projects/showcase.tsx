import { PublicLink } from "../public-link";
import type { PublicProject, ProjectShowcase } from "./types";
import styles from "./showcase.module.css";
export function ProjectCover({
  slug,
  name,
  content,
}: {
  slug: string;
  name: string;
  content: ProjectShowcase;
}) {
  return (
    <div className={`${styles.cover} ${content.icon ? styles.icon : ""}`} data-project={slug}>
      {/* Public eligibility is rechecked on every request; never use an image optimization cache. */}
      {content.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/projects/${encodeURIComponent(slug)}/cover`}
          alt={`${name} 프로젝트 화면 또는 로고`}
          loading="lazy"
        />
      ) : (
        <span>{content.coverText ?? name}</span>
      )}
    </div>
  );
}
export function ShowcaseView({ project }: { project: PublicProject }) {
  const c = project.showcase!;
  return (
    <article className={styles.detail}>
      <PublicLink href="/projects">← 프로젝트</PublicLink>
      <header>
        <p className={styles.meta}>
          {c.category} · {c.period}
        </p>
        <h1>{project.name}</h1>
        <p className={styles.intro}>{c.intro}</p>
      </header>
      {c.image && (
        <figure>
          <ProjectCover slug={project.slug} name={project.name} content={c} />
          <figcaption>
            {c.caption}
            {c.imageSource && (
              <>
                {" "}
                ·{" "}
                <a href={c.imageSource} rel="noopener noreferrer">
                  원본 자료 ↗
                </a>
              </>
            )}
          </figcaption>
        </figure>
      )}
      <section>
        <h2>서비스 소개</h2>
        <p>{c.description}</p>
      </section>
      <div className={styles.facts}>
        <section>
          <h2>팀 구성</h2>
          <p>{c.team}</p>
        </section>
        <section>
          <h2>내 역할</h2>
          <p>{c.role}</p>
        </section>
      </div>
      <section>
        <h2>진행 방식</h2>
        <p>{c.process}</p>
      </section>
      <section>
        <h2>기술과 활용</h2>
        <dl>
          {c.technologyUses.map((t) => (
            <div key={t.name}>
              <dt>{t.name}</dt>
              <dd>{t.usage}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h2>내가 한 일</h2>
        <ul>
          {c.contributions.map((v, i) => (
            <li key={i}>{v}</li>
          ))}
        </ul>
      </section>
      <section>
        <h2>배운 점</h2>
        <p>{c.learning}</p>
      </section>
      <section>
        <h2>더 자세한 자료</h2>
        <div className={styles.links}>
          {c.links.map((l) => (
            <a key={l.url} href={l.url} rel="noopener noreferrer" referrerPolicy="no-referrer">
              {l.label} ↗
            </a>
          ))}
        </div>
      </section>
    </article>
  );
}
