import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PublicLink } from "../public-link";
import { PublicShell } from "../public-shell";
import { getPublicTermDocuments, getPublicTerms } from "@/lib/public-server";
import {
  cataloguePageNumber,
  ListCount,
  ListPagination,
  type CataloguePageProps,
} from "../library/catalogue-navigation";
import { catalogueFilters, catalogueHref } from "../library/catalogue-filters";
import { knowledgeHref } from "../reading-context";
import { PublicPageHeader } from "../public-page-header";
import { publicSearchQuery } from "../search/search-query";
import styles from "../public-pages.module.css";
import catalogue from "../library/catalogue.module.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "용어·키워드 색인",
  description: "가나다와 ABC로 용어와 별칭을 찾아 관련 글을 읽습니다.",
};
type Props = {
  searchParams: Promise<
    Awaited<CataloguePageProps["searchParams"]> & {
      keyword?: string | string[];
      letter?: string | string[];
      term?: string | string[];
      termsPage?: string | string[];
      articlePage?: string | string[];
    }
  >;
};
export default async function IndexPage({ searchParams }: Props) {
  const p = await searchParams;
  if (p.q !== undefined || p.tag !== undefined || p.page !== undefined) {
    const old = catalogueFilters(p);
    redirect(catalogueHref("/library", old.tag, old.query, old.page, old.topic, old.section));
  }
  const letter = publicSearchQuery(p.letter),
    term = publicSearchQuery(p.term),
    keyword = publicSearchQuery(p.keyword);
  const termsPage = cataloguePageNumber(p.termsPage),
    articlePage = cataloguePageNumber(p.articlePage);
  const invalid =
    (letter !== "" && !/^[A-Zㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ#]$/.test(letter)) ||
    keyword.length > 120 ||
    /\p{Cc}/u.test(keyword) ||
    term.length > 48 ||
    /\p{Cc}/u.test(term);
  const [terms, articles] = await Promise.all([
    invalid ? undefined : getPublicTerms(termsPage, letter || undefined, keyword || undefined),
    !invalid && term ? getPublicTermDocuments(term, articlePage) : undefined,
  ]);
  function href(
    next: {
      keyword?: string;
      letter?: string;
      term?: string;
      termsPage?: number;
      articlePage?: number;
    } = {}
  ) {
    const values = { keyword, letter, term, termsPage, articlePage, ...next };
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) if (value) params.set(key, String(value));
    return `/index${params.size ? `?${params}` : ""}${values.term ? "#term-articles" : ""}`;
  }
  const selected = terms?.kind === "ok" ? terms.data.items.find((t) => t.tag === term) : undefined;
  return (
    <>
      <PublicShell />
      <main className={styles.main}>
        <PublicPageHeader
          label="Index · 용어 색인"
          title="용어와 키워드로 찾아 읽기"
          description="가나다·ABC로 키워드와 한영 별칭을 찾아 관련 Journal·Dictionary 글로 이어집니다."
        />
        <form
          action="/index"
          method="get"
          className={catalogue.filters}
          role="search"
          aria-label="용어 색인 찾기"
        >
          <div className={catalogue.keyword}>
            <label htmlFor="term-keyword">용어·별칭 빠르게 찾기</label>
            <input
              id="term-keyword"
              name="keyword"
              type="search"
              maxLength={120}
              defaultValue={keyword}
              placeholder="DNS, 도메인, 가비지 컬렉션…"
            />
          </div>
          <button type="submit">용어 찾기</button>
          {keyword && <PublicLink href="/index">찾기 해제</PublicLink>}
        </form>
        {!invalid && term && (
          <section aria-labelledby="term-articles">
            <div className={catalogue.listHeading}>
              <h2 id="term-articles" className={catalogue.termArticleHeading}>
                {selected?.title ?? term}의 글
              </h2>
              {articles?.kind === "ok" && <ListCount page={articles.data} />}
            </div>
            {articles?.kind !== "ok" ? (
              <p role="alert">
                관련 글을 불러오지 못했습니다. <PublicLink href={href()}>다시 시도</PublicLink>
              </p>
            ) : (
              <>
                {articles.data.items.length ? (
                  <ol className={catalogue.termArticles} start={articlePage * 24 + 1}>
                    {articles.data.items.map(({ document: d, matchedBy, matchedText }) => (
                      <li key={d.slug}>
                        <h3>
                          <PublicLink href={knowledgeHref(d.slug, href())}>{d.title}</PublicLink>
                        </h3>
                        <div>
                          <span>
                            {d.articleSection === "DICTIONARY" ? "Dictionary" : "Journal"}
                          </span>
                          <span>
                            {matchedBy === "TITLE" ? "표제어 일치" : "관련 키워드"} · {matchedText}
                          </span>
                          <time dateTime={d.publishedAt}>
                            {d.publishedAt.slice(0, 10).replaceAll("-", ".")}
                          </time>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p>연결된 공개 글이 없습니다.</p>
                )}
                <ListPagination
                  page={articles.data}
                  href={(articlePage) => href({ articlePage })}
                  label="용어 관련 글 페이지"
                />
              </>
            )}
          </section>
        )}
        <nav className={catalogue.letters} aria-label="용어 첫 글자">
          {["", ..."ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "#"].map(
            (l) => (
              <PublicLink
                key={l}
                href={href({ letter: l, term: "", termsPage: 0, articlePage: 0 })}
                aria-current={letter === l ? "page" : undefined}
              >
                {l || "전체"}
              </PublicLink>
            )
          )}
        </nav>
        {invalid ? (
          <p role="alert">
            찾기 문구는 120자, 선택한 용어는 48자 이내로 입력하고 올바른 첫 글자를 선택하세요.{" "}
            <PublicLink href="/index">색인 처음으로</PublicLink>
          </p>
        ) : terms?.kind !== "ok" ? (
          <p role="alert">
            용어 색인을 불러오지 못했습니다. <PublicLink href={href()}>다시 시도</PublicLink>
          </p>
        ) : (
          <section aria-labelledby="terms-heading">
            <div className={catalogue.listHeading}>
              <h2 id="terms-heading">{letter || "전체"} 키워드</h2>
              <ListCount page={terms.data} />
            </div>
            {terms.data.items.length ? (
              <ul className={catalogue.termList}>
                {terms.data.items.map((t) => (
                  <li key={t.tag}>
                    <PublicLink
                      href={href({ term: t.tag, articlePage: 0 })}
                      aria-current={term === t.tag ? "true" : undefined}
                    >
                      <strong>{t.title}</strong> · {t.documentCount}편
                    </PublicLink>
                    {t.aliases.length > 0 && <p>{t.aliases.join(" · ")}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p>이 목록에 공개 글과 연결된 키워드가 없습니다.</p>
            )}
            <ListPagination
              page={terms.data}
              href={(termsPage) => href({ termsPage, term: "", articlePage: 0 })}
              label="용어 색인 페이지"
            />
          </section>
        )}
      </main>
    </>
  );
}
