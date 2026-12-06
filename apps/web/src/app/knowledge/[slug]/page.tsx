import { PublicLink as Link } from "../../public-link";
import { readingContext } from "../../reading-context";
import { headers } from "next/headers";
import {
  commentOrigins,
  eligibleCommentTerm,
  giscusConfiguration,
} from "../../../lib/giscus-settings";
import { PublicShell } from "../../public-shell";
import { RetryRequest } from "../../retry-request";
import styles from "../../page.module.css";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AppliedInLinks } from "../../projects/applied-in-links";
import { ReadingPathContext, ReadingPathOverview } from "../../reading-paths/reading-path-context";
import { documentPaths } from "../../reading-paths/server";
import { selectedReadingPath } from "../../reading-paths/selected-reading-path";
import { PublicArticle } from "../public-article";
import { publicDocumentMetadata } from "../public-metadata";
import {
  getPublicKnowledgeDocument,
  getPublicDocumentTags,
  getPublicRelatedDocuments,
  getPublicPrerequisites,
  getPublicBacklinks,
  getPublicDocumentVisuals,
} from "@/lib/public-server";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ returnTo?: string | string[]; readingPath?: string | string[] }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await getPublicKnowledgeDocument(slug);
  if (result.kind === "unavailable") {
    return {
      title: "글을 불러올 수 없습니다",
      description: "잠시 후 다시 시도해 주세요.",
      robots: { index: false, follow: false },
    };
  }
  return publicDocumentMetadata(result.kind === "ok" ? result.data : undefined);
}

export default async function KnowledgeDetailPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const context = readingContext(query?.returnTo);
  const result = await getPublicKnowledgeDocument(slug);
  if (result.kind === "not-found") notFound();
  if (result.kind === "unavailable") {
    return (
      <>
        <PublicShell />
        <main className={styles.main}>
          <h1>글을 불러올 수 없습니다</h1>
          <p role="alert">일시적인 연결 문제입니다. 글이 삭제되었다는 뜻은 아닙니다.</p>
          <RetryRequest />
          <p>
            <Link href={context.href}>글 목록</Link> · <Link href="/">홈으로</Link>
          </p>
        </main>
      </>
    );
  }
  const requestHeaders = await headers();
  const configuration = giscusConfiguration(process.env);
  const term = eligibleCommentTerm(result.data);
  const origins = commentOrigins(process.env);
  const comments =
    configuration && origins && term && requestHeaders.get("x-knowledge-comments") === term
      ? { source: `${origins.embed}/comments/${slug}` }
      : undefined;
  const [
    tags,
    related,
    prerequisites,
    backlinks,
    pathContext,
    visuals,
    appliedIn,
    seriesOverview,
    memberships,
  ] = await Promise.all([
    getPublicDocumentTags(slug),
    getPublicRelatedDocuments(slug),
    getPublicPrerequisites(slug),
    result.data.indexable ? getPublicBacklinks(slug) : Promise.resolve(undefined),
    result.data.indexable
      ? ReadingPathContext({
          articleSlug: slug,
          selectedPath: typeof query?.readingPath === "string" ? query.readingPath : undefined,
        })
      : Promise.resolve(null),
    getPublicDocumentVisuals(slug),
    result.data.indexable ? AppliedInLinks({ articleSlug: slug }) : Promise.resolve(null),
    result.data.indexable ? ReadingPathOverview({ articleSlug: slug }) : Promise.resolve(null),
    result.data.indexable ? documentPaths(slug) : Promise.resolve(undefined),
  ]);
  const selection =
    memberships?.kind === "ok"
      ? selectedReadingPath(
          memberships.data,
          slug,
          typeof query?.readingPath === "string" ? query.readingPath : undefined
        )
      : undefined;
  const pathNeighbours = selection
    ? [selection.path.steps[selection.position - 1], selection.path.steps[selection.position + 1]]
        .filter((step) => step !== undefined)
        .map((step) => step.slug)
    : [];
  return (
    <PublicArticle
      pathNeighbours={pathNeighbours}
      appliedIn={appliedIn}
      visuals={visuals.kind === "ok" ? visuals.data : undefined}
      visualsUnavailable={visuals.kind !== "ok"}
      pathContext={pathContext}
      seriesOverview={seriesOverview}
      prerequisites={prerequisites.kind === "ok" ? prerequisites.data : undefined}
      prerequisitesUnavailable={prerequisites.kind !== "ok"}
      backlinks={backlinks?.kind === "ok" ? backlinks.data : undefined}
      backlinksUnavailable={Boolean(backlinks && backlinks.kind !== "ok")}
      returnTo={query?.returnTo}
      comments={comments}
      document={result.data}
      tags={tags.kind === "ok" ? tags.data : undefined}
      tagsUnavailable={tags.kind !== "ok"}
      related={related.kind === "ok" ? related.data : undefined}
      relatedUnavailable={related.kind !== "ok"}
    />
  );
}
