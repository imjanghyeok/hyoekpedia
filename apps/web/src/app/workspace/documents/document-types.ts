import type { ArticleSection } from "../../public-types";
export type DocumentType = "NOTE" | "KNOWLEDGE";
export type DocumentLifecycle = "INBOX" | "DRAFT" | "REVIEW" | "PUBLISHED" | "ARCHIVED";
export type DocumentVisibility = "PRIVATE" | "UNLISTED" | "PUBLIC";
export type KnowledgeMaturity = "SEED" | "GROWING" | "VERIFIED" | "APPLIED";
export type ArchiveFilter = "ACTIVE" | "DRAFTS" | "PUBLISHED" | "ARCHIVED" | "ALL";

export type WorkspaceDocument = {
  id: string;
  type: DocumentType;
  title: string;
  slug: string | null;
  summary: string | null;
  contentMarkdown: string;
  lifecycle: DocumentLifecycle;
  visibility: DocumentVisibility;
  articleSection?: ArticleSection | null;
  knowledgeMaturity: KnowledgeMaturity | null;
  currentRevisionNumber: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  publishedRevisionNumber: number | null;
  archivedAt: string | null;
};

export type WorkspaceDocumentSummary = {
  id: string;
  type: DocumentType;
  title: string;
  summary: string | null;
  lifecycle: DocumentLifecycle;
  visibility: DocumentVisibility;
  articleSection?: ArticleSection | null;
  knowledgeMaturity: KnowledgeMaturity | null;
  currentRevisionNumber: number;
  updatedAt: string;
  archivedAt: string | null;
};

export type PageResponse<T> = {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type RevisionSummary = {
  revisionNumber: number;
  title: string;
  changeReason: string | null;
  createdAt: string;
};

export type DocumentRevision = RevisionSummary & {
  documentId: string;
  summary: string | null;
  contentMarkdown: string;
};

export type WorkspaceError = { code?: string; correlationId?: string };

export function formatUtcTimestamp(value: string): string {
  const iso = new Date(value).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

export function shouldApplyLatestResponse(requestId: number, latestRequestId: number): boolean {
  return requestId === latestRequestId;
}

export async function workspaceErrorCode(response: Response): Promise<string> {
  try {
    return ((await response.json()) as WorkspaceError).code ?? "REQUEST_FAILED";
  } catch {
    return "REQUEST_FAILED";
  }
}

export function errorMessage(code: string): string {
  switch (code) {
    case "STALE_DOCUMENT_REVISION":
      return "This document changed after you opened it. Load the latest revision for comparison before saving again.";
    case "DOCUMENT_RELATION_CYCLE":
      return "These prerequisite links would create a cycle. Change the selection and save again. Your draft remains here.";
    case "DOCUMENT_ARCHIVED":
      return "Restore this document before editing it.";
    case "KNOWLEDGE_MATURITY_REQUIRED":
      return "Choose a maturity for a knowledge document.";
    case "KNOWLEDGE_MATURITY_NOT_ALLOWED":
      return "Notes cannot have knowledge maturity.";
    case "DOCUMENT_TRANSITION_INVALID":
      return "That lifecycle change is not available from the current state.";
    case "DOCUMENT_VALIDATION_FAILED":
      return "Check the title, Markdown body, and field size limits.";
    case "ASSET_REFERENCE_INVALID":
      return "An image reference is missing or belongs to another document. Attach an image to this document and replace the reference; your draft remains here.";
    case "PUBLICATION_VALIDATION_FAILED":
      return "Use a lowercase slug with words separated by single hyphens.";
    case "PUBLICATION_STATE_INVALID":
      return "This document is not in the required state for that publication action.";
    case "SLUG_ALREADY_EXISTS":
      return "That public slug is already in use. Choose another one.";
    default:
      return "The request could not be completed. Try again.";
  }
}
