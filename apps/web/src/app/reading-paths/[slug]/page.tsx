import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicLink } from "../../public-link";
import { PublicShell } from "../../public-shell";
import { RetryRequest } from "../../retry-request";
import { readingPath } from "../server";
import styles from "../reading-paths.module.css";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const result = await readingPath((await params).slug);
  if (result.kind !== "ok")
    return { title: "읽기 경로를 불러올 수 없습니다", robots: { index: false, follow: false } };
  const path = result.data;
  const canonical = `/reading-paths/${path.slug}`;
  return {
    title: path.title,
    description: path.introduction,
    referrer: "no-referrer",
    alternates: { canonical },
    openGraph: { title: path.title, description: path.introduction, url: canonical },
  };
}
export default async function ReadingPathPage({ params }: Props) {
  const result = await readingPath((await params).slug);
  if (result.kind === "not-found") notFound();
  if (result.kind !== "ok")
    return (
      <>
        <PublicShell />
        <main className={styles.main}>
          <h1>읽기 경로를 불러올 수 없습니다</h1>
          <p role="alert">잠시 후 다시 시도해 주세요.</p>
          <RetryRequest />
          <PublicLink href="/reading-paths">경로 목록</PublicLink>
        </main>
      </>
    );
  const path = result.data;
  return (
    <>
      <PublicShell />
      <main className={styles.main}>
        <PublicLink href="/reading-paths">읽기 경로 목록</PublicLink>
        <h1>{path.title}</h1>
        <p>{path.introduction}</p>
        <p>권장 대상: {path.audience || "제한 없음"}</p>
        <p>이 순서는 작성자의 읽기 제안이며 선수 조건이나 난이도 판정이 아닙니다.</p>
        <ol>
          {path.steps.map((step) => (
            <li key={step.slug}>
              <PublicLink href={`/knowledge/${step.slug}?readingPath=${path.slug}`}>
                {step.title}
              </PublicLink>
              <p>{step.summary}</p>
            </li>
          ))}
        </ol>
      </main>
    </>
  );
}
