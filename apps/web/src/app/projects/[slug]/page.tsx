import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicShell } from "../../public-shell";
import { PublicLink } from "../../public-link";
import { publicProject } from "../server";
import { ProjectView } from "../project-view";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = (await params).slug;
  const result = await publicProject(slug);
  return result.kind === "ok"
    ? {
        title: result.data.name,
        description: result.data.showcase?.intro ?? result.data.summary,
        referrer: "no-referrer",
        alternates: { canonical: `/projects/${result.data.slug}` },
      }
    : { title: "프로젝트를 확인할 수 없습니다", robots: { index: false, follow: false } };
}
export default async function ProjectPage({ params }: Props) {
  const slug = (await params).slug;
  const result = await publicProject(slug);
  if (result.kind === "not-found") notFound();
  return (
    <>
      <PublicShell />
      <main style={{ maxWidth: "60rem", margin: "auto", padding: "2rem 1rem" }}>
        {result.kind === "ok" ? (
          <ProjectView project={result.data} />
        ) : (
          <p role="alert">
            프로젝트를 불러오지 못했습니다.{" "}
            <PublicLink href={`/projects/${encodeURIComponent(slug)}`}>다시 시도</PublicLink>
          </p>
        )}
        <PublicLink href="/projects">프로젝트 목록으로</PublicLink>
      </main>
    </>
  );
}
