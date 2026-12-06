import type { Metadata } from "next";
import { PublicLink } from "../public-link";
import { LibrarySeries } from "./library-series";
import { LibraryArticleCard } from "./library-article-card";
import { PublicShell } from "../public-shell";
import {
  getPublicKnowledgePage,
  getPublicTags,
  getPublicTopics,
  getPublicTopicPage,
} from "@/lib/public-server";
import { CatalogueNavigation, ListCount, type CataloguePageProps } from "./catalogue-navigation";
import {
  catalogueFilters,
  catalogueHref,
  TopicNavigation,
  IndexFilters,
} from "./catalogue-filters";
import { PublicPageHeader, PublicEmptyState } from "../public-page-header";
import styles from "../public-pages.module.css";
import catalogueStyles from "./catalogue.module.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "주제별 기술 글",
  description: "관심 있는 주제로 들어가 글의 소개를 읽고, 시리즈에서 읽기 순서를 골라보세요.",
};
export default async function LibraryPage({ searchParams }: CataloguePageProps) {
  const { page, tag, query, topic, invalid } = catalogueFilters({
    ...(await searchParams),
    section: undefined,
  });
  const selectedSection = "JOURNAL";
  const [result, tags, series, topics] = await Promise.all([
    invalid
      ? Promise.resolve(undefined)
      : topic
        ? getPublicTopicPage(topic, page, 24, query || undefined, tag || undefined, selectedSection)
        : getPublicKnowledgePage(page, 24, query || undefined, tag || undefined, selectedSection),
    getPublicTags(),
    !tag && !query && !topic ? LibrarySeries() : Promise.resolve(null),
    getPublicTopics(selectedSection),
  ]);
  const href = catalogueHref("/library", tag, query, page, topic);
  const selectedTopic =
    topics.kind === "ok" ? topics.data.items.find((t) => t.slug === topic) : undefined;
  const selected =
    tags.kind === "ok"
      ? tags.data.find((t) => t.normalizedName === tag.toLowerCase())?.displayName
      : undefined;
  return (
    <>
      <PublicShell />
      <main className={styles.main}>
        <PublicPageHeader
          label="Library · 주제별 탐색"
          title="주제로 찾아 읽기"
          description="관심 있는 주제를 고르고, Journal에 담은 경험과 개발 기록을 찾아 읽어보세요."
        />
        <IndexFilters
          tags={tags.kind === "ok" ? tags.data : []}
          selected={tag}
          query={query}
          topic={topic}
        />
        {topics.kind === "ok" ? (
          <TopicNavigation catalogue={topics.data} selected={topic} />
        ) : (
          <p role="status">
            주제와 글 수를 불러오지 못했습니다. 아래 글 목록은 계속 이용할 수 있습니다.
          </p>
        )}
        <section aria-labelledby="volumes">
          <div className={catalogueStyles.listHeading}>
            <h2 id="volumes">
              {topic
                ? `${selectedTopic?.title ?? "선택한 주제"}의 글`
                : tag
                  ? `${selected ?? tag}의 글`
                  : query
                    ? "찾은 글"
                    : "최근 게시한 글"}
            </h2>
            {result?.kind === "ok" && <ListCount page={result.data} />}
          </div>
          {invalid ? (
            <p role="alert">
              올바른 주제를 선택하고 분류는 48자, 키워드는 200자 이내로 입력하세요. 제어 문자는
              사용할 수 없습니다. <PublicLink href="/library">모든 주제로</PublicLink>
            </p>
          ) : result?.kind !== "ok" ? (
            <p role="alert" className={styles.empty}>
              글 목록을 불러오지 못했습니다. <PublicLink href={href}>다시 시도</PublicLink>
            </p>
          ) : (
            <>
              {result.data.items.length ? (
                <div className={catalogueStyles.books}>
                  {result.data.items.map((d) => (
                    <LibraryArticleCard key={d.slug} document={d} returnTo={href} />
                  ))}
                </div>
              ) : (
                page === 0 &&
                (topic || tag || query ? (
                  <p className={styles.empty}>
                    이 조건에 맞는 글이 없습니다.{" "}
                    <PublicLink href="/library">모든 주제로</PublicLink>
                  </p>
                ) : result.data.totalElements === 0 ? (
                  <PublicEmptyState title="공개할 글을 준비하고 있습니다.">
                    게시된 글이 아직 없습니다. 글이 공개되면 이곳에서 읽을 수 있습니다.
                  </PublicEmptyState>
                ) : (
                  <p className={styles.empty}>
                    목록에 표시할 글이 없습니다. <PublicLink href="/library">다시 시도</PublicLink>
                  </p>
                ))
              )}
              <CatalogueNavigation
                page={result.data}
                path="/library"
                query={query}
                tag={tag}
                topic={topic}
              />
            </>
          )}
        </section>
        {series}
      </main>
    </>
  );
}
