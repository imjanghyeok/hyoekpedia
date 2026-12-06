import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  documentFormFingerprint,
  isEditorHistoryGuard,
  shouldBlockDirtyNavigation,
} from "./document-editor";
import { DocumentList } from "./document-list";
import { RevisionHistoryView } from "./revision-history";
import {
  errorMessage,
  formatUtcTimestamp,
  shouldApplyLatestResponse,
  type WorkspaceDocumentSummary,
} from "./document-types";

const document: WorkspaceDocumentSummary = {
  id: "00000000-0000-0000-0000-000000000001",
  type: "KNOWLEDGE",
  title: "Transaction boundaries",
  summary: "Private draft",
  lifecycle: "DRAFT",
  visibility: "PRIVATE",
  knowledgeMaturity: "SEED",
  currentRevisionNumber: 2,
  updatedAt: "2026-08-12T01:00:00Z",
  archivedAt: null,
};

describe("document workspace states", () => {
  it("renders private document metadata and detail navigation", () => {
    const html = renderToStaticMarkup(<DocumentList documents={[document]} />);

    expect(html).toContain("Transaction boundaries");
    expect(html).toContain("기술 글 · 작성 중 · 버전 2");
    expect(html).toContain(`/workspace/documents/${document.id}`);
    expect(html).not.toContain("# Transactions");
    expect(html).toContain("2026-08-12 01:00 UTC");
  });

  it("detects form changes through a stable fingerprint", () => {
    const initial = {
      type: "NOTE" as const,
      title: "Capture",
      summary: "",
      contentMarkdown: "Body",
      lifecycle: "INBOX" as const,
      knowledgeMaturity: "" as const,
      changeReason: "",
    };

    expect(documentFormFingerprint(initial)).not.toBe(
      documentFormFingerprint({ ...initial, contentMarkdown: "Changed" })
    );
  });

  it("blocks client-side navigation until dirty edits are explicitly discarded", () => {
    expect(shouldBlockDirtyNavigation(true, false, false)).toBe(true);
    expect(shouldBlockDirtyNavigation(true, false, true)).toBe(false);
    expect(shouldBlockDirtyNavigation(true, true, false)).toBe(false);
    expect(shouldBlockDirtyNavigation(false, false, false)).toBe(false);
  });

  it("recognizes only the editor's browser-history sentinel", () => {
    expect(isEditorHistoryGuard({ knowledgeOsEditorGuard: true })).toBe(true);
    expect(isEditorHistoryGuard({ knowledgeOsEditorGuard: false })).toBe(false);
    expect(isEditorHistoryGuard(null)).toBe(false);
  });

  it("presents stale update recovery without exposing internals", () => {
    expect(errorMessage("STALE_DOCUMENT_REVISION")).toContain(
      "Load the latest revision for comparison"
    );
    expect(errorMessage("STALE_DOCUMENT_REVISION")).not.toContain("SQL");
  });

  it("formats hydrated timestamps independently from the runtime time zone", () => {
    expect(formatUtcTimestamp("2026-08-12T23:59:31.123Z")).toBe("2026-08-12 23:59 UTC");
  });

  it("rejects an older response after a newer list request starts", () => {
    expect(shouldApplyLatestResponse(1, 2)).toBe(false);
    expect(shouldApplyLatestResponse(2, 2)).toBe(true);
  });

  it("keeps older revision snapshots reachable through pagination", () => {
    const html = renderToStaticMarkup(
      <RevisionHistoryView
        documentId={document.id}
        page={{
          items: [
            {
              revisionNumber: 120,
              title: "Latest",
              changeReason: null,
              createdAt: "2026-08-12T01:00:00Z",
            },
          ],
          page: 0,
          size: 20,
          totalElements: 120,
          totalPages: 6,
        }}
        onPageChange={() => undefined}
      />
    );

    expect(html).toContain("이력 1 / 6쪽");
    expect(html).toContain("이전 버전");
    expect(html).toContain(`/revisions/120`);
  });
});
