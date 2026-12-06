"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import {
  formatUtcTimestamp,
  shouldApplyLatestResponse,
  type PageResponse,
  type RevisionSummary,
  type DocumentRevision,
} from "./document-types";
import { compareRevisionLines } from "./revision-comparison";
import styles from "./documents.module.css";

export function RevisionHistory({
  documentId,
  initialPage,
  onNavigate,
  onSessionExpired,
  currentText,
  currentRevisionNumber,
  publishedRevisionNumber,
  disabled = false,
  onRestore,
}: {
  documentId: string;
  initialPage: PageResponse<RevisionSummary>;
  onNavigate?: (event: { preventDefault: () => void }) => void;
  onSessionExpired?: () => void;
  currentText?: { title: string; summary: string; contentMarkdown: string };
  currentRevisionNumber?: number;
  publishedRevisionNumber?: number | null;
  disabled?: boolean;
  onRestore?: (revision: DocumentRevision) => void;
}) {
  const router = useRouter();
  const [page, setPage] = useState(initialPage);
  const [error, setError] = useState<string>();
  const latestRequest = useRef(0);
  const snapshotRequest = useRef(0);
  const [loading, setLoading] = useState(false);
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [selectedRevision, setSelectedRevision] = useState<DocumentRevision>();
  async function compare(revisionNumber: number) {
    const request = ++snapshotRequest.current;
    setSnapshotLoading(true);
    setError(undefined);
    try {
      const response = await fetch(
        `/api/workspace/documents/${documentId}/revisions/${revisionNumber}`,
        { cache: "no-store", credentials: "same-origin" }
      );
      if (request !== snapshotRequest.current) return;
      if (response.status === 401) {
        onSessionExpired?.();
        setError("로그인이 만료됐습니다. 작성 중인 내용은 유지됩니다.");
        return;
      }
      if (!response.ok) {
        setError("과거 버전을 불러오지 못했습니다. 다시 선택해 주세요.");
        return;
      }
      const snapshot = (await response.json()) as DocumentRevision;
      if (request === snapshotRequest.current) setSelectedRevision(snapshot);
    } catch {
      if (request === snapshotRequest.current)
        setError("연결하지 못했습니다. 작성 중인 내용은 유지됩니다.");
    } finally {
      if (request === snapshotRequest.current) setSnapshotLoading(false);
    }
  }

  async function load(nextPage: number) {
    const requestId = ++latestRequest.current;
    setError(undefined);
    setLoading(true);
    try {
      const response = await fetch(
        `/api/workspace/documents/${documentId}/revisions?page=${nextPage}&size=${page.size}`,
        { cache: "no-store", credentials: "same-origin" }
      );
      if (response.status === 401) {
        if (shouldApplyLatestResponse(requestId, latestRequest.current)) {
          if (onSessionExpired) onSessionExpired();
          else router.push("/login?error=session-expired");
        }
        return;
      }
      if (!response.ok) {
        if (shouldApplyLatestResponse(requestId, latestRequest.current)) {
          setError("변경 이력을 불러오지 못했습니다.");
        }
        return;
      }
      const nextResult = (await response.json()) as PageResponse<RevisionSummary>;
      if (shouldApplyLatestResponse(requestId, latestRequest.current)) {
        setPage(nextResult);
      }
    } catch {
      if (shouldApplyLatestResponse(requestId, latestRequest.current)) {
        setError("연결하지 못했습니다. 다시 시도해 주세요.");
      }
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }

  const lines =
    selectedRevision && currentText
      ? compareRevisionLines(selectedRevision.contentMarkdown, currentText.contentMarkdown)
      : undefined;
  return (
    <>
      <RevisionHistoryView
        documentId={documentId}
        page={page}
        error={error}
        onNavigate={onNavigate}
        loading={loading}
        disabled={disabled || snapshotLoading}
        currentRevisionNumber={currentRevisionNumber}
        publishedRevisionNumber={publishedRevisionNumber}
        onCompare={currentText ? (revisionNumber) => void compare(revisionNumber) : undefined}
        onPageChange={(nextPage) => void load(nextPage)}
      />
      {snapshotLoading && <p role="status">과거 버전을 불러오는 중입니다…</p>}
      {selectedRevision && currentText && (
        <section className={styles.revisionCompare} aria-label="과거 버전 비교">
          <h3>버전 {selectedRevision.revisionNumber} ↔ 현재 편집 내용</h3>
          <p>저장 전 작성 중인 내용과 비교합니다. 과거 버전과 공개된 글은 바뀌지 않습니다.</p>
          <dl>
            <dt>과거 제목</dt>
            <dd>{selectedRevision.title}</dd>
            <dt>현재 제목</dt>
            <dd>{currentText.title}</dd>
            <dt>과거 요약</dt>
            <dd>{selectedRevision.summary || "없음"}</dd>
            <dt>현재 요약</dt>
            <dd>{currentText.summary || "없음"}</dd>
          </dl>
          {lines ? (
            <div className={styles.revisionDiff} aria-label="본문 변경 비교">
              <p>− 과거 내용 · + 현재 내용</p>
              {lines.map((line, index) => (
                <div key={index} data-change={line.kind}>
                  <span aria-hidden="true">
                    {line.kind === "removed" ? "− " : line.kind === "added" ? "+ " : "  "}
                  </span>
                  {line.text || " "}
                </div>
              ))}
            </div>
          ) : (
            <div className={styles.revisionColumns}>
              <section>
                <h4>과거 본문</h4>
                <pre>{selectedRevision.contentMarkdown}</pre>
              </section>
              <section>
                <h4>현재 본문</h4>
                <pre>{currentText.contentMarkdown}</pre>
              </section>
            </div>
          )}
          <p>
            제목·요약·본문만 불러옵니다. 현재 분류·시리즈·이미지·연결·공개 설정은 유지됩니다. 불러온
            뒤 저장해야 새 버전이 생깁니다.
          </p>
          {onRestore && (
            <button
              type="button"
              disabled={disabled || snapshotLoading}
              onClick={() => onRestore(selectedRevision)}
            >
              이 버전을 편집 초안으로 불러오기
            </button>
          )}
        </section>
      )}
    </>
  );
}

export function RevisionHistoryView({
  documentId,
  page,
  error,
  onNavigate,
  onPageChange,
  onCompare,
  currentRevisionNumber,
  publishedRevisionNumber,
  loading = false,
  disabled = false,
}: {
  documentId: string;
  page: PageResponse<RevisionSummary>;
  error?: string;
  onNavigate?: (event: { preventDefault: () => void }) => void;
  onPageChange: (page: number) => void;
  onCompare?: (revisionNumber: number) => void;
  currentRevisionNumber?: number;
  publishedRevisionNumber?: number | null;
  loading?: boolean;
  disabled?: boolean;
}) {
  return (
    <section className={styles.revisions} aria-labelledby="revisions-heading">
      <h2 id="revisions-heading">저장된 변경 이력</h2>
      {loading && <p role="status">이력을 불러오는 중입니다…</p>}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {page.items.length === 0 ? (
        <p>첫 발행본부터 수정 이력이 남습니다.</p>
      ) : (
        <ol>
          {page.items.map((revision) => (
            <li key={revision.revisionNumber}>
              <Link
                href={`/workspace/documents/${documentId}/revisions/${revision.revisionNumber}`}
                onNavigate={onNavigate}
              >
                버전 {revision.revisionNumber} · {revision.title || "제목 없음"}
              </Link>
              <span>
                {revision.revisionNumber === currentRevisionNumber && "현재 작업본 · "}
                {revision.revisionNumber === publishedRevisionNumber && "마지막 게시본 · "}
              </span>
              {onCompare && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onCompare(revision.revisionNumber)}
                >
                  버전 {revision.revisionNumber} 비교
                </button>
              )}
              <span>
                {revision.changeReason || "변경 이유를 입력하지 않음"} ·{" "}
                {formatUtcTimestamp(revision.createdAt)}
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className={styles.pagination}>
        <button
          type="button"
          disabled={loading || disabled || page.page === 0}
          onClick={() => onPageChange(page.page - 1)}
        >
          최근 버전
        </button>
        <span>
          이력 {page.page + 1} / {Math.max(page.totalPages, 1)}쪽
        </span>
        <button
          type="button"
          disabled={loading || disabled || page.page + 1 >= page.totalPages}
          onClick={() => onPageChange(page.page + 1)}
        >
          이전 버전
        </button>
      </div>
    </section>
  );
}
