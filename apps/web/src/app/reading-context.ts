import type { ArticleSection } from "./public-types";
import { cataloguePageNumber } from "./library/catalogue-navigation";
import { publicSearchQuery } from "./search/search-query";

export type ReadingContext = { href: string; label: string };

/** Accept only the implemented public lists, never an arbitrary redirect or extra query. */
export function readingContext(
  value: string | string[] | undefined,
  articleSection?: ArticleSection
): ReadingContext {
  const fallback: ReadingContext =
    articleSection === "DICTIONARY"
      ? { href: "/dictionary", label: "Dictionary" }
      : { href: "/library", label: "Library" };
  if (
    typeof value !== "string" ||
    value.length > 4096 ||
    !/^\/(library|index|search|journal(?:\/external)?|dictionary)(\?|$)/.test(value)
  )
    return fallback;
  const url = new URL(value, "https://reading-context.invalid");
  if (
    (url.hash &&
      !(
        url.pathname === "/index" &&
        url.hash === "#term-articles" &&
        url.searchParams.has("term")
      )) ||
    url.origin !== "https://reading-context.invalid"
  )
    return fallback;
  const permitted = ["/search", "/library", "/index"].includes(url.pathname)
    ? url.pathname === "/index"
      ? ["page", "q", "tag", "letter", "term", "termsPage", "articlePage", "keyword"]
      : ["page", "q", "tag", ...(url.pathname === "/library" ? ["topic", "section"] : [])]
    : url.pathname === "/journal"
      ? ["page", "collection", "articlePage"]
      : ["page", "q"];
  for (const key of url.searchParams.keys()) {
    if (!permitted.includes(key) || url.searchParams.getAll(key).length !== 1) return fallback;
  }
  const page = cataloguePageNumber(url.searchParams.get("page") ?? undefined);
  const query = publicSearchQuery(url.searchParams.get("q") ?? undefined);
  const tag = publicSearchQuery(url.searchParams.get("tag") ?? undefined);
  if (
    query.length > (url.pathname === "/dictionary" ? 120 : 200) ||
    tag.length > 48 ||
    /\p{Cc}/u.test(query + tag)
  )
    return fallback;
  const topic = url.searchParams.get("topic") ?? "";
  if (topic && (topic.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic))) return fallback;
  const collection = url.searchParams.get("collection") ?? "";
  if (collection && (collection.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(collection)))
    return fallback;
  const section = url.searchParams.get("section") ?? "";
  if (section && section !== "JOURNAL" && section !== "DICTIONARY") return fallback;
  const keyword = url.searchParams.get("keyword") ?? "";
  if (keyword.length > 120 || /\p{Cc}/u.test(keyword)) return fallback;
  const term = url.searchParams.get("term") ?? "";
  const letter = url.searchParams.get("letter") ?? "";
  if (
    term.length > 48 ||
    /\p{Cc}/u.test(term) ||
    (letter && !/^[A-Zㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ#]$/.test(letter))
  )
    return fallback;
  const parameters = new URLSearchParams();
  if (keyword) parameters.set("keyword", keyword);
  if (section) parameters.set("section", section);
  if (term) parameters.set("term", term);
  if (letter) parameters.set("letter", letter);
  for (const key of ["termsPage", "articlePage"]) {
    const value = cataloguePageNumber(url.searchParams.get(key) ?? undefined);
    if (value) parameters.set(key, String(value));
  }
  if (topic) parameters.set("topic", topic);
  if (collection) parameters.set("collection", collection);
  if (query) parameters.set("q", query);
  if (tag) parameters.set("tag", tag);
  if (page) parameters.set("page", String(page));
  return {
    href: `${url.pathname}${parameters.size ? `?${parameters}` : ""}${url.hash}`,
    label: url.pathname.startsWith("/journal")
      ? "Journal"
      : url.pathname === "/dictionary"
        ? "Dictionary"
        : url.pathname === "/search"
          ? "Search results"
          : url.pathname === "/index"
            ? "Index"
            : "Library",
  };
}

export function knowledgeHref(slug: string, returnTo?: string) {
  const path = `/knowledge/${encodeURIComponent(slug)}`;
  return returnTo
    ? `${path}?${new URLSearchParams({ returnTo: readingContext(returnTo).href })}`
    : path;
}
