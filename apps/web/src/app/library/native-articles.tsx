import { getPublicKnowledgePage } from "@/lib/public-server";
import { PublicShell } from "../public-shell";
import { PublicLink } from "../public-link";
import { PublicPageHeader } from "../public-page-header";
import type { ArticleSection } from "../public-types";
import { LibraryArticleCard } from "./library-article-card";
import { ListCount, ListPagination } from "./catalogue-navigation";
import styles from "../public-pages.module.css";
import catalogue from "./catalogue.module.css";

export async function NativeArticles({ section, page }: { section: ArticleSection; page: number }) {
  const dictionary = section === "DICTIONARY";
  const name = dictionary ? "Dictionary" : "Journal";
  const path = dictionary ? "/dictionary" : "/journal";
  const href = (p: number) => `${path}${p ? `?${dictionary ? "page" : "articlePage"}=${p}` : ""}`;
  const result = await getPublicKnowledgePage(page, 24, undefined, undefined, section);
  return (
    <>
      <PublicShell />
      <main className={styles.main}>
        <PublicPageHeader
          label={name}
          title={dictionary ? "개념과 용어를 찾아 읽기" : "질문에서 시작하는 글"}
          description={
            dictionary
              ? "원리와 예시, 오해와 트레이드오프를 개념 이름으로 다시 찾아 읽습니다."
              : "기술을 이해하고 문제를 풀어 가는 과정을 한 편의 글로 읽습니다."
          }
        />
        <section aria-labelledby="native-articles">
          <div className={catalogue.listHeading}>
            <h2 id="native-articles">{name}의 글</h2>
            {result.kind === "ok" && <ListCount page={result.data} />}
          </div>
          {result.kind !== "ok" ? (
            <p role="alert">
              글 목록을 불러오지 못했습니다. <PublicLink href={href(page)}>다시 시도</PublicLink>
            </p>
          ) : (
            <>
              {result.data.items.length ? (
                <div className={catalogue.books}>
                  {result.data.items.map((d) => (
                    <LibraryArticleCard key={d.slug} document={d} returnTo={href(page)} />
                  ))}
                </div>
              ) : (
                <p>
                  {page > 0
                    ? "이 페이지에는 글이 없습니다."
                    : dictionary
                      ? "아직 Dictionary 글이 없습니다. 개념과 용어에 관한 글을 이곳에 차근차근 채워 갈 예정입니다."
                      : "아직 공개된 Journal 글이 없습니다."}
                </p>
              )}
              <ListPagination page={result.data} href={href} label={`${name} 페이지`} />
            </>
          )}
        </section>
      </main>
    </>
  );
}
