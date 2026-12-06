import type { Metadata } from "next";
import { PublicLink as Link } from "../public-link";
import { getPublicKnowledgePage, getPublicTags } from "@/lib/public-server";
import { knowledgeHref } from "../reading-context";
import { PublicShell } from "../public-shell";
import {
  CatalogueNavigation,
  cataloguePageNumber,
  ListCount,
} from "../library/catalogue-navigation";
import { publicSearchQuery } from "./search-query";
import styles from "../public-pages.module.css";
import { PublicPageHeader } from "../public-page-header";
import catalogue from "../library/catalogue.module.css";
import searchStyles from "./search.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "기술 글 검색",
  description: "공개된 기술 글의 제목과 본문에서 키워드를 찾습니다.",
  robots: { index: false, follow: true },
  referrer: "no-referrer",
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string | string[];
    tag?: string | string[];
    page?: string | string[];
  }>;
}) {
  const parameters = await searchParams;
  const query = publicSearchQuery(parameters.q);
  const page = cataloguePageNumber(parameters.page);
  const tag = publicSearchQuery(parameters.tag);
  const tagList = await getPublicTags();
  const invalidQuery = query.length > 200 || query.includes("\0");
  const invalidTag = tag.length > 48 || /\p{Cc}/u.test(tag);
  const result =
    (query || tag) && !invalidQuery && !invalidTag
      ? await getPublicKnowledgePage(page, 20, query, tag)
      : undefined;

  return (
    <>
      <PublicShell />
      <main className={styles.main}>
        <PublicPageHeader
          label="Search · 검색"
          title="궁금한 기술 찾아보기"
          description="공개된 글의 제목과 본문에서 키워드를 찾습니다."
        />
        <form action="/search" method="get" role="search" className={catalogue.filters}>
          <div className={catalogue.keyword}>
            <label htmlFor="public-query">공개 글 검색</label>
            <input
              id="public-query"
              name="q"
              type="search"
              defaultValue={query}
              maxLength={200}
              aria-describedby="search-help"
            />
          </div>
          <div>
            <label htmlFor="public-tag">태그로 좁히기</label>
            <select id="public-tag" name="tag" defaultValue={tag}>
              <option value="">모든 태그</option>
              {tag &&
                (tagList.kind !== "ok" ||
                  !tagList.data.some((item) => item.normalizedName === tag)) && (
                  <option value={tag}>{tag}</option>
                )}
              {tagList.kind === "ok" &&
                tagList.data.map((item) => (
                  <option key={item.normalizedName} value={item.normalizedName}>
                    {item.displayName}
                  </option>
                ))}
            </select>
          </div>
          <button type="submit">검색</button>
          {tagList.kind !== "ok" && (
            <p>태그 목록을 불러오지 못했습니다. 키워드 검색은 이용할 수 있습니다.</p>
          )}
          <p id="search-help">
            최대 200자까지 입력할 수 있습니다. 검색어는 주소와 브라우저 기록에 남으니 개인정보나
            비밀값은 넣지 마세요.
          </p>
        </form>
        {invalidQuery || invalidTag ? (
          <p role="alert">검색어는 200자, 태그는 48자 이하로 입력하고 제어 문자는 빼 주세요.</p>
        ) : !result ? (
          <p className={styles.empty}>
            검색어를 입력하면 관련 글을 보여드립니다. 예: WebSocket, 쿠키, Docker
          </p>
        ) : result.kind !== "ok" ? (
          <section aria-label="Search unavailable">
            <p role="alert">검색 결과를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>
            <form action="/search" method="get">
              <input type="hidden" name="q" value={query} />
              <input type="hidden" name="tag" value={tag} />
              <input type="hidden" name="page" value={page} />
              <button type="submit">다시 시도</button>
            </form>
          </section>
        ) : (
          <section aria-labelledby="search-results">
            <div className={catalogue.listHeading}>
              <h2 id="search-results">검색 결과</h2>
              <ListCount page={result.data} />
            </div>
            {result.data.items.length > 0 ? (
              <ol className={searchStyles.results} start={page * result.data.size + 1}>
                {result.data.items.map((item) => (
                  <li key={item.slug}>
                    <h3>
                      <Link
                        href={knowledgeHref(
                          item.slug,
                          `/search?${new URLSearchParams({ q: query, tag, page: String(page) })}`
                        )}
                      >
                        {item.title}
                      </Link>
                    </h3>
                    <small>
                      {item.articleSection === "DICTIONARY"
                        ? "Dictionary · 개념과 용어"
                        : "Journal · 기술 이야기"}
                    </small>
                    {item.summary && <p>{item.summary}</p>}
                  </li>
                ))}
              </ol>
            ) : (
              page === 0 && <p>검색 결과가 없습니다. 다른 기술명이나 키워드로 다시 찾아보세요.</p>
            )}
            <CatalogueNavigation page={result.data} path="/search" query={query} tag={tag} />
          </section>
        )}
      </main>
    </>
  );
}
