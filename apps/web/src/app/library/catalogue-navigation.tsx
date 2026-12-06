import { PublicLink as Link } from "../public-link";

import { parsePublicPage, type PublicPage } from "../public-types";
import styles from "./catalogue.module.css";

export type CataloguePageProps = {
  searchParams: Promise<{
    page?: string | string[];
    tag?: string | string[];
    q?: string | string[];
    topic?: string | string[];
    section?: string | string[];
  }>;
};

export function cataloguePageNumber(value: string | string[] | undefined): number {
  const page = parsePublicPage(value);
  // The public API binds page to a signed 32-bit integer.
  return page <= 2_147_483_647 ? page : 0;
}

export function CatalogueNavigation({
  page,
  path,
  query,
  tag,
  topic,
  section,
}: {
  page: PublicPage<unknown>;
  path: "/library" | "/index" | "/search";
  query?: string;
  tag?: string;
  topic?: string;
  section?: string;
}) {
  function href(number = 0) {
    const parameters = new URLSearchParams();
    if (section) parameters.set("section", section);
    if (topic) parameters.set("topic", topic);
    if (query) parameters.set("q", query);
    if (tag) parameters.set("tag", tag);
    if (number > 0) parameters.set("page", String(number));
    return `${path}${parameters.size ? `?${parameters}` : ""}`;
  }
  return <ListPagination page={page} href={href} />;
}

export function ListCount({ page }: { page: PublicPage<unknown> }) {
  const start = page.items.length ? page.page * page.size + 1 : 0;
  const end = page.items.length
    ? Math.min(page.page * page.size + page.items.length, page.totalElements)
    : 0;
  return (
    <span
      className={styles.count}
      aria-label={
        page.items.length
          ? `전체 ${page.totalElements}개 중 ${start}부터 ${end}까지`
          : `표시된 항목 없음, 전체 ${page.totalElements}개`
      }
    >
      {page.items.length ? `${start}–${end}` : "0"} / {page.totalElements}
    </span>
  );
}

export function ListPagination({
  page,
  href,
  label = "글 목록 페이지",
}: {
  page: PublicPage<unknown>;
  href: (number: number) => string;
  label?: string;
}) {
  if (!page.items.length && page.page > 0) {
    return (
      <nav className={styles.pagination} aria-label={label}>
        <Link className={styles.previous} href={href(0)}>
          ← 첫 페이지로
        </Link>
        <span className={styles.pagePosition}>목록 끝</span>
      </nav>
    );
  }
  if (page.totalPages <= 1) return null;
  return (
    <nav className={styles.pagination} aria-label={label}>
      {page.page > 0 ? (
        <Link className={styles.previous} rel="prev" href={href(page.page - 1)}>
          ← 이전 페이지
        </Link>
      ) : (
        <span className={styles.previous} aria-disabled="true">
          ← 이전 페이지
        </span>
      )}
      <span
        className={styles.pagePosition}
        aria-label={`${page.totalPages}페이지 중 ${page.page + 1}페이지`}
      >
        {page.page + 1} / {page.totalPages}
      </span>
      {page.page + 1 < page.totalPages ? (
        <Link className={styles.next} rel="next" href={href(page.page + 1)}>
          다음 페이지 →
        </Link>
      ) : (
        <span className={styles.next} aria-disabled="true">
          다음 페이지 →
        </span>
      )}
    </nav>
  );
}
