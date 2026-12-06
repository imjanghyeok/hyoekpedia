import type { PublicKnowledgeSummary, PublicPage } from "../app/public-types";

const PAGE_SIZE = 100;
const LANDING_PATHS = [
  "",
  "/main",
  "/library",
  "/journal",
  "/dictionary",
  "/reading-paths",
  "/index",
  "/visuals",
  "/projects",
  "/about",
];
const MAX_SITEMAP_ARTICLES = 50_000 - LANDING_PATHS.length;

type PageLoader = (
  page: number,
  size: number
) => Promise<
  { kind: "ok"; data: PublicPage<PublicKnowledgeSummary> } | { kind: "not-found" | "unavailable" }
>;

/** XML 1.0 excludes most control characters, even when HTML escaping is correct. */
export function xmlText(value: string): string {
  return Array.from(value)
    .filter((character) => {
      const code = character.codePointAt(0)!;
      return (
        code === 9 ||
        code === 10 ||
        code === 13 ||
        (code >= 32 && code <= 0xd7ff) ||
        (code >= 0xe000 && code <= 0xfffd) ||
        (code >= 0x10000 && code <= 0x10ffff)
      );
    })
    .join("")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function validateSummary(document: PublicKnowledgeSummary): void {
  if (
    !document ||
    typeof document.title !== "string" ||
    typeof document.slug !== "string" ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(document.slug) ||
    (document.summary !== null && typeof document.summary !== "string") ||
    !Number.isFinite(Date.parse(document.publishedAt)) ||
    !Number.isFinite(Date.parse(document.updatedAt))
  ) {
    throw new Error("Invalid public summary");
  }
}

/** Read only the public discovery API; never use Workspace or direct unlisted lookup. */
export async function discoveryDocuments(
  load: PageLoader,
  latestOnly = false
): Promise<PublicKnowledgeSummary[]> {
  const documents = new Map<string, PublicKnowledgeSummary>();
  for (let page = 0; page < Math.ceil(MAX_SITEMAP_ARTICLES / PAGE_SIZE); page += 1) {
    const result = await load(page, PAGE_SIZE);
    if (result.kind !== "ok") throw new Error("Public discovery unavailable");
    const data = result.data;
    if (
      !Array.isArray(data.items) ||
      data.page !== page ||
      data.size !== PAGE_SIZE ||
      !Number.isInteger(data.totalPages) ||
      data.totalPages < 0 ||
      !Number.isInteger(data.totalElements) ||
      data.totalElements < 0 ||
      (!latestOnly && data.totalElements > MAX_SITEMAP_ARTICLES) ||
      data.items.length > PAGE_SIZE
    ) {
      throw new Error("Invalid public page");
    }
    for (const document of data.items) {
      validateSummary(document);
      documents.set(document.slug, document);
      if (!latestOnly && documents.size > MAX_SITEMAP_ARTICLES) {
        throw new Error("Sitemap capacity exceeded during pagination");
      }
    }
    if (latestOnly || page + 1 >= data.totalPages) return [...documents.values()];
  }
  throw new Error("Sitemap capacity exceeded");
}

function articleUrl(origin: string, slug: string): string {
  return `${origin}/knowledge/${encodeURIComponent(slug)}`;
}

export function rssXml(origin: string, documents: PublicKnowledgeSummary[]): string {
  const items = documents
    .map((document) => {
      const url = xmlText(articleUrl(origin, document.slug));
      return (
        `<item><title>${xmlText(document.title)}</title><link>${url}</link>` +
        `<guid isPermaLink="true">${url}</guid>` +
        `<description>${xmlText(document.summary ?? "")}</description>` +
        `<pubDate>${new Date(document.publishedAt).toUTCString()}</pubDate></item>`
      );
    })
    .join("");
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<rss version="2.0"><channel><title>Hyeokpedia</title>' +
    `<link>${xmlText(origin)}</link><description>검토한 기술 지식 글</description><language>ko</language>` +
    items +
    "</channel></rss>"
  );
}

export function sitemapXml(origin: string, documents: PublicKnowledgeSummary[]): string {
  const articles = documents
    .map(
      (document) =>
        `<url><loc>${xmlText(articleUrl(origin, document.slug))}</loc>` +
        `<lastmod>${new Date(document.updatedAt).toISOString()}</lastmod></url>`
    )
    .join("");
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    LANDING_PATHS.map((path) => `<url><loc>${xmlText(origin + path)}</loc></url>`).join("") +
    articles +
    "</urlset>"
  );
}
