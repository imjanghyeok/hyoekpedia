import type { Metadata } from "next";

import type { PublicKnowledgeDocument } from "../public-types";

const NOT_FOUND_METADATA: Metadata = {
  title: "Document not found",
  description: "This public knowledge document is not available.",
  robots: { index: false, follow: false },
};

export function publicDocumentMetadata(document: PublicKnowledgeDocument | undefined): Metadata {
  if (!document) return NOT_FOUND_METADATA;

  const description = document.summary || "A reviewed technical knowledge document.";
  const canonical = `/knowledge/${document.slug}`;
  return {
    title: document.title,
    description,
    referrer: "no-referrer",
    robots: document.indexable ? undefined : { index: false, follow: false },
    alternates: { canonical },
    openGraph: {
      type: "article",
      title: document.title,
      description,
      url: canonical,
      publishedTime: document.publishedAt,
      modifiedTime: document.updatedAt,
    },
  };
}
