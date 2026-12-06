export type ArticleSection = "JOURNAL" | "DICTIONARY";
export type PublicTerm = {
  tag: string;
  title: string;
  aliases: string[];
  letter: string;
  documentCount: number;
};
export type KnowledgeMaturity = "SEED" | "GROWING" | "VERIFIED" | "APPLIED";

export type PublicKnowledgeSummary = {
  title: string;
  slug: string;
  summary: string | null;
  articleSection?: ArticleSection;
  knowledgeMaturity: KnowledgeMaturity;
  publishedAt: string;
  updatedAt: string;
};

export type PublicKnowledgeDocument = PublicKnowledgeSummary & {
  renderedHtml: string;
  renderingPolicyVersion: string;
  indexable: boolean;
  commentTerm?: string | null;
};

export type PublicPage<T> = {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export function formatPublicDate(value: string): string {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function parsePublicPage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^\d+$/.test(raw)) return 0;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

export type PublicTag = { normalizedName: string; displayName: string };

export type PublicTopic = { slug: string; title: string; documentCount: number };
export type PublicTopicCatalogue = { items: PublicTopic[]; totalDocuments: number };
