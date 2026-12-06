import { ProjectCover } from "./showcase";
import showcaseStyles from "./showcase.module.css";
import { ListPagination } from "../library/catalogue-navigation";
import { PublicPageHeader, PublicEmptyState } from "../public-page-header";
import type { Metadata } from "next";
import { PublicShell } from "../public-shell";
import { PublicLink } from "../public-link";
import { cataloguePageNumber } from "../library/catalogue-navigation";
import { publicProjects } from "./server";
import styles from "../public-pages.module.css";
export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<{ page?: string | string[] }> };
const href = (page: number) => (page ? `/projects?page=${page}` : "/projects");
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = cataloguePageNumber((await searchParams).page);
  const result = await publicProjects(page);
  return {
    title: "Projects",
    description: "만든 서비스와 맡은 역할, 기술을 활용하며 배운 점을 소개합니다.",
    referrer: "no-referrer",
    alternates: result.kind === "ok" ? { canonical: href(page) } : undefined,
    robots: result.kind === "ok" ? undefined : { index: false, follow: false },
  };
}
export default async function ProjectsPage({ searchParams }: Props) {
  const page = cataloguePageNumber((await searchParams).page);
  const result = await publicProjects(page);
  return (
    <>
      <PublicShell />
      <main className={styles.main}>
        <PublicPageHeader
          label="Projects · 프로젝트"
          title="만들고 배운 것들"
          description="서비스부터 구현 과정까지, 프로젝트와 그 안에서의 경험을 소개합니다."
        />
        {result.kind !== "ok" ? (
          <p role="alert">
            프로젝트 목록을 불러오지 못했습니다.{" "}
            <PublicLink href={href(page)}>다시 시도</PublicLink>
          </p>
        ) : (
          <>
            {result.data.items.length ? (
              <ul className={showcaseStyles.grid}>
                {result.data.items.map((p) => (
                  <li key={p.slug} className={showcaseStyles.card}>
                    {p.showcase && (
                      <PublicLink href={`/projects/${p.slug}`}>
                        <ProjectCover slug={p.slug} name={p.name} content={p.showcase} />
                      </PublicLink>
                    )}
                    {p.showcase && (
                      <p className={showcaseStyles.meta}>
                        {p.showcase.category} · {p.showcase.period}
                      </p>
                    )}
                    <h2>
                      <PublicLink href={`/projects/${p.slug}`}>{p.name}</PublicLink>
                    </h2>
                    <p>{p.showcase?.intro ?? p.summary}</p>
                    <p className={showcaseStyles.meta}>{p.showcase?.role ?? p.roleDescription}</p>
                  </li>
                ))}
              </ul>
            ) : page || result.data.totalElements !== 0 ? (
              <p>이 목록에 공개된 프로젝트가 없습니다.</p>
            ) : (
              <PublicEmptyState title="소개할 프로젝트를 준비하고 있습니다.">
                아직 공개된 프로젝트 소개가 없습니다. 지금은 기술 글과 다이어그램을 이용할 수
                있습니다.
              </PublicEmptyState>
            )}
            <ListPagination page={result.data} href={href} label="프로젝트 페이지" />
          </>
        )}
      </main>
    </>
  );
}
