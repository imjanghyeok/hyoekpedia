import { ListPagination } from "../library/catalogue-navigation";
import { PublicPageHeader, PublicEmptyState } from "../public-page-header";
import type { Metadata } from "next";
import { PublicShell } from "../public-shell";
import { PublicLink } from "../public-link";
import { RetryRequest } from "../retry-request";
import { getPublicVisuals } from "@/lib/public-server";
import { cataloguePageNumber } from "../library/catalogue-navigation";
import styles from "../public-pages.module.css";
export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<{ page?: string | string[] }> };
const href = (page: number) => (page ? `/visuals?page=${page}` : "/visuals");
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = cataloguePageNumber((await searchParams).page);
  const result = await getPublicVisuals(page);
  return {
    title: "시각화 설명",
    description: "검토한 그림과 텍스트 설명을 함께 읽습니다.",
    referrer: "no-referrer",
    alternates: { canonical: href(page) },
    robots:
      result.kind !== "ok" || (page > 0 && !result.data.items.length)
        ? { index: false, follow: false }
        : undefined,
  };
}
export default async function VisualsPage({ searchParams }: Props) {
  const page = cataloguePageNumber((await searchParams).page);
  const result = await getPublicVisuals(page);
  return (
    <>
      <PublicShell />
      <main className={styles.main}>
        <PublicPageHeader
          label="Visuals · 다이어그램"
          title="그림으로 따라가는 기술의 흐름"
          description="요청이 이동하고 상태가 바뀌는 과정을 다이어그램으로 살펴봅니다."
        />
        {result.kind !== "ok" ? (
          <>
            <p role="alert">시각화 목록을 불러오지 못했습니다. 잠시 후 다시 시도하세요.</p>
            <RetryRequest />
          </>
        ) : (
          <>
            {!result.data.items.length &&
              (page || result.data.totalElements !== 0 ? (
                <p>이 페이지에는 공개 시각화가 없습니다.</p>
              ) : (
                <PublicEmptyState title="공개할 다이어그램을 준비하고 있습니다.">
                  게시된 그림이 아직 없습니다. 먼저 기술 글에서 개념과 예제를 살펴보세요.
                </PublicEmptyState>
              ))}
            <ul className={styles.cards}>
              {result.data.items.map((item) => (
                <li key={item.slug}>
                  {item.scenes[0] && (
                    <PublicLink
                      className={styles.thumbnail}
                      href={`/visuals/${item.slug}`}
                      aria-label={`${item.title} 그림 보기`}
                    >
                      <svg
                        width="1080"
                        height={item.scenes[0].contentHeight ?? 1920}
                        viewBox={`0 0 1080 ${item.scenes[0].contentHeight ?? 1920}`}
                        aria-hidden="true"
                      />
                      {/* Approved SVG stays an image. Empty intrinsic sizer works under CSP. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.scenes[0].imageUrl}
                        alt={item.scenes[0].caption}
                        loading="lazy"
                      />
                    </PublicLink>
                  )}
                  <h2>
                    <PublicLink href={`/visuals/${item.slug}`}>{item.title}</PublicLink>
                  </h2>
                  <p>{item.summary}</p>
                </li>
              ))}
            </ul>
            <ListPagination page={result.data} href={href} label="시각화 목록 페이지" />
          </>
        )}
      </main>
    </>
  );
}
