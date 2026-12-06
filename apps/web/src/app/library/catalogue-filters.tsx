import { PublicLink } from "../public-link";
import type { PublicTag, PublicTopicCatalogue } from "../public-types";
import { publicSearchQuery } from "../search/search-query";
import { cataloguePageNumber } from "./catalogue-navigation";
import styles from "./catalogue.module.css";
export function catalogueFilters(p: {
  page?: string | string[];
  q?: string | string[];
  tag?: string | string[];
  topic?: string | string[];
  section?: string | string[];
}) {
  const page = cataloguePageNumber(p.page),
    query = publicSearchQuery(p.q),
    tag = publicSearchQuery(p.tag),
    topic = publicSearchQuery(p.topic),
    section = publicSearchQuery(p.section);
  return {
    page,
    query,
    tag,
    topic,
    section,
    invalid:
      (section !== "" && section !== "JOURNAL" && section !== "DICTIONARY") ||
      (topic !== "" && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic)) ||
      topic.length > 80 ||
      query.length > 200 ||
      tag.length > 48 ||
      /\p{Cc}/u.test(query + tag),
  };
}
export function catalogueHref(
  path: "/library" | "/index",
  tag = "",
  query = "",
  page = 0,
  topic = "",
  section = ""
) {
  const p = new URLSearchParams();
  if (section) p.set("section", section);
  if (topic) p.set("topic", topic);
  if (query) p.set("q", query);
  if (tag) p.set("tag", tag);
  if (page) p.set("page", String(page));
  return `${path}${p.size ? `?${p}` : ""}`;
}
export function TopicNavigation({
  catalogue,
  selected = "",
  section = "",
}: {
  catalogue: PublicTopicCatalogue;
  selected?: string;
  section?: string;
}) {
  return (
    <nav className={styles.topics} aria-label="주제별 글">
      <PublicLink
        href={catalogueHref("/library", "", "", 0, "", section)}
        aria-current={!selected ? "page" : undefined}
      >
        <span>모든 주제</span>
        <small>{catalogue.totalDocuments}</small>
      </PublicLink>
      {catalogue.items.map((topic) => (
        <PublicLink
          key={topic.slug}
          href={catalogueHref("/library", "", "", 0, topic.slug, section)}
          aria-current={selected === topic.slug ? "page" : undefined}
        >
          <span>{topic.title}</span>
          <small>{topic.documentCount}</small>
        </PublicLink>
      ))}
    </nav>
  );
}
export function IndexFilters({
  tags,
  selected,
  query,
  topic = "",
  section = "",
}: {
  tags: PublicTag[];
  selected: string;
  query: string;
  topic?: string;
  section?: string;
}) {
  return (
    <form action="/library" method="get" role="search" className={styles.filters}>
      {topic && <input type="hidden" name="topic" value={topic} />}
      {section && <input type="hidden" name="section" value={section} />}
      <div>
        <label htmlFor="index-category">분류</label>
        <select id="index-category" name="tag" defaultValue={selected}>
          <option value="">모든 분류</option>
          {selected && !tags.some((t) => t.normalizedName === selected) && (
            <option value={selected}>{selected}</option>
          )}
          {tags.map((t) => (
            <option key={t.normalizedName} value={t.normalizedName}>
              {t.displayName}
            </option>
          ))}
        </select>
      </div>
      <div className={styles.keyword}>
        <label htmlFor="index-query">키워드</label>
        <input
          id="index-query"
          name="q"
          type="search"
          defaultValue={query}
          maxLength={200}
          placeholder="제목과 소개에서 찾기"
        />
      </div>
      <button type="submit">찾기</button>
      {(selected || query) && (
        <PublicLink href={catalogueHref("/library", "", "", 0, topic, section)}>
          전체 글 보기
        </PublicLink>
      )}
    </form>
  );
}
