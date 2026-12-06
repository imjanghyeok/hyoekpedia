"use client";

import { clearRecoveryOnLogout } from "./draft-recovery";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import type { OwnerSession } from "../session-state";
import { DocumentList } from "./document-list";
import {
  shouldApplyLatestResponse,
  type ArchiveFilter,
  type PageResponse,
  type WorkspaceDocumentSummary,
} from "./document-types";
import styles from "./documents.module.css";

export function WorkspaceDashboard({
  owner,
  initialPage,
}: {
  owner: OwnerSession;
  initialPage: PageResponse<WorkspaceDocumentSummary>;
}) {
  const router = useRouter();
  const [page, setPage] = useState(initialPage);
  const [archive, setArchive] = useState<ArchiveFilter>("ACTIVE");
  const [error, setError] = useState<string>();
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const latestRequest = useRef(0);

  async function load(nextArchive: ArchiveFilter, nextPage = 0, nextQuery = appliedQuery) {
    const requestId = ++latestRequest.current;
    setError(undefined);
    setLoading(true);
    try {
      const response = await fetch(
        `/api/workspace/documents?${new URLSearchParams({ archive: nextArchive, page: String(nextPage), size: "20", q: nextQuery })}`,
        { cache: "no-store", credentials: "same-origin" }
      );
      if (response.status === 401) {
        if (shouldApplyLatestResponse(requestId, latestRequest.current)) {
          router.push("/login?error=session-expired");
        }
        return;
      }
      if (!response.ok) {
        if (shouldApplyLatestResponse(requestId, latestRequest.current)) {
          setError("글 목록을 불러오지 못했습니다. 기존 목록을 유지합니다. 다시 시도해 주세요.");
        }
        return;
      }
      const nextResult = (await response.json()) as PageResponse<WorkspaceDocumentSummary>;
      if (shouldApplyLatestResponse(requestId, latestRequest.current)) {
        setArchive(nextArchive);
        setAppliedQuery(nextQuery);
        setPage(nextResult);
      }
    } catch {
      if (shouldApplyLatestResponse(requestId, latestRequest.current)) {
        setError("서버에 연결하지 못했습니다. 기존 목록을 유지합니다.");
      }
    } finally {
      if (shouldApplyLatestResponse(requestId, latestRequest.current)) setLoading(false);
    }
  }

  async function logout() {
    clearRecoveryOnLogout();
    try {
      const response = await fetch("/api/workspace/session/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: { [owner.csrfHeaderName]: owner.csrfToken },
      });
      router.push(response.ok ? "/login" : "/login?error=session-expired");
      router.refresh();
    } catch {
      setError("Could not sign out because the API is unavailable.");
    }
  }

  return (
    <section className={styles.dashboard} aria-labelledby="workspace-heading">
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>관리자 · {owner.login}</p>
          <h1 id="workspace-heading">글 관리</h1>
        </div>
        <div className={styles.actions}>
          <Link className={styles.primaryAction} href="/workspace/write">
            새 글 작성
          </Link>
          <Link className={styles.secondaryAction} href="/workspace/reading-paths">
            시리즈 관리
          </Link>
          <Link className={styles.secondaryAction} href="/workspace/projects">
            프로젝트 관리
          </Link>
          <Link className={styles.secondaryAction} href="/workspace/visual-explanations">
            그림 관리
          </Link>
          <button className={styles.secondaryAction} type="button" onClick={() => void logout()}>
            로그아웃
          </button>
        </div>
      </header>
      <form
        className={styles.filters}
        onSubmit={(event) => {
          event.preventDefault();
          void load(archive, 0, query.trim());
        }}
      >
        <label className={styles.searchField}>
          글 제목 검색
          <input
            value={query}
            maxLength={200}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="제목으로 글 찾기"
          />
        </label>
        <button type="submit" disabled={loading}>
          검색
        </button>
        {appliedQuery && (
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setQuery("");
              void load(archive, 0, "");
            }}
          >
            검색 지우기
          </button>
        )}
      </form>
      <nav className={styles.filters} aria-label="글 목록 필터">
        {(["ACTIVE", "DRAFTS", "PUBLISHED", "ARCHIVED", "ALL"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={archive === value}
            disabled={loading}
            onClick={() => void load(value)}
          >
            {
              {
                ACTIVE: "작성·게시 글",
                DRAFTS: "초안",
                PUBLISHED: "발행",
                ARCHIVED: "이전 보관 글",
                ALL: "전체 글",
              }[value]
            }
          </button>
        ))}
      </nav>
      <p role="status">
        {loading
          ? "글 목록을 불러오고 있습니다…"
          : `${page.totalElements}편${appliedQuery ? ` · 제목에 ‘${appliedQuery}’ 포함` : ""}`}
      </p>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <DocumentList documents={page.items} />
      <div className={styles.pagination}>
        <button
          type="button"
          disabled={loading || page.page === 0}
          onClick={() => void load(archive, page.page - 1)}
        >
          이전
        </button>
        <span>
          {page.page + 1} / {Math.max(page.totalPages, 1)} 페이지 · 총 {page.totalElements}편
        </span>
        <button
          type="button"
          disabled={loading || page.page + 1 >= page.totalPages}
          onClick={() => void load(archive, page.page + 1)}
        >
          다음
        </button>
      </div>
    </section>
  );
}
