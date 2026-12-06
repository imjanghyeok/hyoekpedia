import type { Metadata } from "next";
import { getPublicDictionary } from "@/lib/public-server";
import { cataloguePageNumber, ListCount, ListPagination } from "../library/catalogue-navigation";
import { publicSearchQuery } from "../search/search-query";
import { PublicShell } from "../public-shell";
import { PublicLink } from "../public-link";
import { PublicPageHeader } from "../public-page-header";
import { LibraryArticleCard } from "../library/library-article-card";
import styles from "../public-pages.module.css";
import catalogue from "../library/catalogue.module.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Dictionary",
  description: "개념과 용어를 표제어·한영 별칭으로 찾아 읽습니다.",
};
export default async function DictionaryPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[]; q?: string | string[] }>;
}) {
  const params = await searchParams;
  const page = cataloguePageNumber(params.page);
  const query = publicSearchQuery(params.q);
  const invalid =
    query.length > 120 || /\p{Cc}/u.test(typeof params.q === "string" ? params.q : query);
  const result = invalid ? undefined : await getPublicDictionary(page, query);
  function href(next = page) {
    const p = new URLSearchParams();
    if (query) p.set("q", query);
    if (next) p.set("page", String(next));
    return `/dictionary${p.size ? `?${p}` : ""}`;
  }
  return (
    <>
      <PublicShell />
      <main className={styles.main}>
        <PublicPageHeader
          label="Dictionary"
          title="개념과 용어를 찾아 읽기"
          description="원리와 예시, 오해와 트레이드오프를 개념 이름으로 다시 찾아 읽습니다."
        />
        <form
          action="/dictionary"
          method="get"
          role="search"
          aria-label="사전 찾기"
          className={catalogue.filters}
        >
          <div className={catalogue.keyword}>
            <label htmlFor="dictionary-query">표제어·별칭</label>
            <input
              id="dictionary-query"
              name="q"
              type="search"
              maxLength={120}
              defaultValue={query}
              placeholder="DNS, 도메인, 인증…"
            />
          </div>
          <button type="submit">사전 찾기</button>
          {query && <PublicLink href="/dictionary">찾기 해제</PublicLink>}
        </form>
        <section aria-labelledby="dictionary-results">
          <div className={catalogue.listHeading}>
            <h2 id="dictionary-results">{query ? `‘${query}’ 찾기` : "Dictionary의 글"}</h2>
            {result?.kind === "ok" && <ListCount page={result.data} />}
          </div>
          {invalid ? (
            <p role="alert">
              검색어는 제어문자 없이 120자 이내로 입력하세요.{" "}
              <PublicLink href="/dictionary">사전 처음으로</PublicLink>
            </p>
          ) : result?.kind !== "ok" ? (
            <p role="alert">
              사전을 불러오지 못했습니다. <PublicLink href={href()}>다시 시도</PublicLink>
            </p>
          ) : (
            <>
              {result.data.items.length ? (
                <div className={catalogue.books}>
                  {result.data.items.map((match) => (
                    <div key={match.document.slug}>
                      <LibraryArticleCard document={match.document} returnTo={href()} />
                      {match.matchedBy && (
                        <p>
                          {match.matchedBy === "ALIAS" ? "별칭" : "표제어"} 일치 ·{" "}
                          {match.matchedText}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p>
                  {page > 0
                    ? "이 페이지에는 글이 없습니다."
                    : query
                      ? "이 표제어·별칭에 맞는 공개 사전이 없습니다."
                      : "아직 Dictionary 글이 없습니다."}
                </p>
              )}
              <ListPagination page={result.data} href={href} label="Dictionary 페이지" />
            </>
          )}
        </section>
      </main>
    </>
  );
}
