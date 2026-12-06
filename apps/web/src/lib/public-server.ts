import { graphSearch } from "@/app/constellation/observation-query";
import type { PublicVisual } from "../app/visuals/visual-types";
import "server-only";

import { cache } from "react";

import { serverApiOrigin } from "@/lib/server-api";
import type {
  PublicKnowledgeDocument,
  PublicKnowledgeSummary,
  PublicPage,
  PublicTag,
  ArticleSection,
  PublicTerm,
} from "@/app/public-types";

export type PublicResult<T> =
  { kind: "ok"; data: T } | { kind: "not-found" } | { kind: "unavailable" };

async function publicServerFetch<T>(path: string): Promise<PublicResult<T>> {
  if (!path.startsWith("/api/public/") || path.includes("/../")) {
    throw new Error("Public pages may call only explicit /api/public/ paths");
  }

  let response: Response;
  try {
    response = await fetch(`${serverApiOrigin()}${path}`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
  } catch {
    return { kind: "unavailable" };
  }

  if (response.status === 404) return { kind: "not-found" };
  if (!response.ok) return { kind: "unavailable" };
  try {
    return { kind: "ok", data: (await response.json()) as T };
  } catch {
    return { kind: "unavailable" };
  }
}

export function getPublicKnowledgePage(
  page: number,
  size: number,
  query?: string,
  tag?: string,
  section?: ArticleSection,
  order?: "PUBLISHED" | "UPDATED"
) {
  const parameters = new URLSearchParams({ page: String(page), size: String(size) });
  if (query) parameters.set("q", query);
  if (tag) parameters.set("tag", tag);
  if (section) parameters.set("section", section);
  if (order) parameters.set("order", order);
  return publicServerFetch<PublicPage<PublicKnowledgeSummary>>(
    `/api/public/documents?${parameters}`
  );
}

export const getPublicKnowledgeDocument = cache(function getPublicKnowledgeDocument(slug: string) {
  return publicServerFetch<PublicKnowledgeDocument>(
    `/api/public/documents/${encodeURIComponent(slug)}`
  );
});

export function getPublicTags() {
  return publicServerFetch<PublicTag[]>("/api/public/tags");
}

export function getPublicDocumentTags(slug: string) {
  return publicServerFetch<PublicTag[]>(`/api/public/documents/${encodeURIComponent(slug)}/tags`);
}

export function getPublicRelatedDocuments(slug: string) {
  return publicServerFetch<PublicKnowledgeSummary[]>(
    `/api/public/documents/${encodeURIComponent(slug)}/related`
  );
}

export function getPublicPrerequisites(slug: string) {
  return publicServerFetch<PublicKnowledgeSummary[]>(
    `/api/public/documents/${encodeURIComponent(slug)}/prerequisites`
  );
}
export function getPublicBacklinks(slug: string) {
  return publicServerFetch<{
    relatedBy: PublicKnowledgeSummary[];
    requiredBy: PublicKnowledgeSummary[];
  }>(`/api/public/documents/${encodeURIComponent(slug)}/backlinks`);
}

export const getPublicVisual = cache((slug: string) =>
  publicServerFetch<PublicVisual>(`/api/public/visuals/${encodeURIComponent(slug)}`)
);
export const getPublicVisuals = cache((page: number) =>
  publicServerFetch<PublicPage<PublicVisual>>(`/api/public/visuals?page=${page}&size=20`)
);
export function getPublicDocumentVisuals(slug: string) {
  return publicServerFetch<PublicVisual[]>(
    `/api/public/documents/${encodeURIComponent(slug)}/visuals`
  );
}

export function getPublicKnowledgeGraph(
  selection: import("@/app/constellation/observation-query").SkySelection
) {
  return publicServerFetch<import("@/app/constellation/graph-types").GalaxySky>(
    `/api/public/knowledge-galaxies?${graphSearch(selection)}`
  );
}

export function getPublicTopics(section?: ArticleSection) {
  return publicServerFetch<import("@/app/public-types").PublicTopicCatalogue>(
    `/api/public/topics${section ? `?section=${section}` : ""}`
  );
}

export function getPublicTopicPage(
  topic: string,
  page: number,
  size: number,
  query?: string,
  tag?: string,
  section?: ArticleSection
) {
  const parameters = new URLSearchParams({ page: String(page), size: String(size) });
  if (query) parameters.set("q", query);
  if (tag) parameters.set("tag", tag);
  if (section) parameters.set("section", section);
  return publicServerFetch<PublicPage<PublicKnowledgeSummary>>(
    `/api/public/topics/${encodeURIComponent(topic)}/documents?${parameters}`
  );
}

export function getPublicTerms(page = 0, letter?: string, keyword?: string) {
  const p = new URLSearchParams({ page: String(page), size: "60" });
  if (letter) p.set("letter", letter);
  if (keyword) p.set("q", keyword);
  return publicServerFetch<PublicPage<PublicTerm>>(`/api/public/terms?${p}`);
}

export type PublicTermMatch = {
  document: PublicKnowledgeSummary;
  matchedBy: "TITLE" | "ALIAS" | "TAG" | null;
  matchedText: string | null;
};
export function getPublicDictionary(page = 0, query = "") {
  const parameters = new URLSearchParams({ page: String(page), size: "24" });
  if (query) parameters.set("q", query);
  return publicServerFetch<PublicPage<PublicTermMatch>>(`/api/public/dictionary?${parameters}`);
}
export function getPublicTermDocuments(tag: string, page = 0) {
  return publicServerFetch<PublicPage<PublicTermMatch>>(
    `/api/public/terms/${encodeURIComponent(tag)}/documents?page=${page}&size=24`
  );
}
