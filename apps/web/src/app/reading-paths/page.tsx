import { ListPagination } from "../library/catalogue-navigation";
import { PublicPageHeader, PublicEmptyState } from "../public-page-header";
import { readingPage } from "./navigation";
import type { Metadata } from "next";
import { PublicLink } from "../public-link";
import { PublicShell } from "../public-shell";
import { RetryRequest } from "../retry-request";
import { readingPaths } from "./server";
import styles from "../public-pages.module.css";
export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<{ page?: string | string[] }> };
const href = (page: number) => (page ? `/reading-paths?page=${page}` : "/reading-paths");
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = readingPage((await searchParams).page);
  const result = await readingPaths(page);
  return {
    title: "기술 글 시리즈",
    description: "작성자가 정한 순서로 지식을 이어 읽는 경로입니다.",
    referrer: "no-referrer",
    alternates: { canonical: href(page) },
    robots:
      result.kind !== "ok" || (page > 0 && !result.data.items.length)
        ? { index: false, follow: false }
        : undefined,
  };
}
export default async function ReadingPathsPage({ searchParams }: Props) {
  const page = readingPage((await searchParams).page);
  const result = await readingPaths(page);
  return (
    <>
      <PublicShell />
      <main className={styles.main}>
        <PublicPageHeader
          label="Series · 시리즈"
          title="시리즈로 차례대로 읽기"
          description="여러 글을 하나의 주제로 묶어 정해진 순서로 읽는 목록입니다."
        />
        {result.kind !== "ok" ? (
          <>
            <p role="alert">시리즈를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>
            <RetryRequest />
          </>
        ) : (
          <>
            {!result.data.items.length &&
              (page || result.data.totalElements !== 0 ? (
                <p>이 페이지에는 시리즈가 없습니다.</p>
              ) : (
                <PublicEmptyState title="기술 글 시리즈를 준비하고 있습니다.">
                  아직 공개된 경로는 없습니다. 개별 기술 글은 Library에서 바로 읽을 수 있습니다.
                </PublicEmptyState>
              ))}
            <ul className={styles.cards}>
              {result.data.items.map((path) => (
                <li key={path.slug}>
                  <h2>
                    <PublicLink href={`/reading-paths/${path.slug}`}>{path.title}</PublicLink>
                  </h2>
                  <p>{path.introduction}</p>
                  <p>
                    {path.steps.length}편 ·{" "}
                    <PublicLink href={`/reading-paths/${path.slug}`}>전체 목차 →</PublicLink>
                  </p>
                  <p>권장 대상: {path.audience || "제한 없음"}</p>
                </li>
              ))}
            </ul>
            <ListPagination page={result.data} href={href} label="시리즈 목록 페이지" />
          </>
        )}
      </main>
    </>
  );
}
