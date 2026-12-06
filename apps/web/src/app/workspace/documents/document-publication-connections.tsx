"use client";

import { useEffect, useEffectEvent, useState } from "react";
import Link from "next/link";
import type { ReadingPage, WorkspaceReadingPath } from "../../reading-paths/types";
import type { WorkspaceDocument } from "./document-types";
import styles from "./document-assets.module.css";

type Connections = {
  documentId: string;
  revision: number;
  tags: string[];
  related: string[];
  paths: WorkspaceReadingPath[];
};

export function DocumentPublicationConnections({
  document,
  onFailure,
  onNavigate,
}: {
  document: WorkspaceDocument;
  onFailure: (response: Response) => Promise<void>;
  onNavigate: (event: { preventDefault: () => void }) => void;
}) {
  const [connections, setConnections] = useState<Connections>();
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const failure = useEffectEvent(onFailure);
  const id = document.id;
  const revision = document.currentRevisionNumber;
  useEffect(() => {
    const controller = new AbortController();
    async function read<T>(url: string): Promise<T> {
      const response = await fetch(url, {
        cache: "no-store",
        credentials: "same-origin",
        signal: controller.signal,
      });
      if (!response.ok) {
        if (!controller.signal.aborted && (response.status === 401 || response.status === 403))
          await failure(response);
        throw new Error("Connections unavailable");
      }
      return response.json() as Promise<T>;
    }
    async function load() {
      try {
        const [tags, related] = await Promise.all([
          read<{ document: WorkspaceDocument; tags: { displayName: string }[] }>(
            `/api/workspace/documents/${id}/tags`
          ),
          read<{ document: WorkspaceDocument; relatedDocuments: { title: string }[] }>(
            `/api/workspace/documents/${id}/related`
          ),
        ]);
        // A partial scan or mixed document revision must never look like an unconnected article.
        if (
          tags.document.id !== id ||
          related.document.id !== id ||
          tags.document.currentRevisionNumber !== revision ||
          related.document.currentRevisionNumber !== revision
        )
          throw new Error("Revision changed");
        const allPaths: WorkspaceReadingPath[] = [];
        let first: ReadingPage<WorkspaceReadingPath> | undefined;
        let page = 0;
        for (;;) {
          const result = await read<ReadingPage<WorkspaceReadingPath>>(
            `/api/workspace/reading-paths?page=${page}&size=20`
          );
          if (
            !Number.isInteger(result.totalElements) ||
            result.totalElements < 0 ||
            !Number.isInteger(result.totalPages) ||
            result.totalPages !== Math.ceil(result.totalElements / 20) ||
            result.totalPages > 100 ||
            result.page !== page ||
            result.size !== 20 ||
            !Array.isArray(result.items) ||
            result.items.length !== Math.min(20, Math.max(0, result.totalElements - page * 20))
          )
            throw new Error("Incomplete scan");
          if (
            first &&
            (first.totalElements !== result.totalElements || first.totalPages !== result.totalPages)
          )
            throw new Error("List changed");
          first ??= result;
          allPaths.push(...result.items);
          if (++page >= result.totalPages) break;
        }
        if (
          new Set(allPaths.map((path) => path.id)).size !== first!.totalElements ||
          allPaths.length !== first!.totalElements
        )
          throw new Error("Duplicate or missing paths");
        // Offset ordering can change while another tab edits a path. Recheck the newest page.
        const latest = await read<ReadingPage<WorkspaceReadingPath>>(
          "/api/workspace/reading-paths?page=0&size=20"
        );
        if (JSON.stringify(latest) !== JSON.stringify(first))
          throw new Error("List changed during scan");
        const paths = allPaths.filter(
          (path) =>
            !path.archived &&
            (path.steps.some((step) => step.id === id) ||
              path.publishedSteps.some((step) => step.id === id))
        );
        if (!controller.signal.aborted) {
          setConnections({
            documentId: id,
            revision,
            tags: tags.tags.map((tag) => tag.displayName),
            related: related.relatedDocuments.map((item) => item.title),
            paths,
          });
          setError(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setConnections(undefined);
          setError(true);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [id, revision, reload]);
  const current =
    connections?.documentId === id && connections.revision === revision ? connections : undefined;
  return (
    <section className={styles.assets} aria-label="게시 전 분류와 시리즈 확인">
      <h2>게시 전 분류와 시리즈 확인</h2>
      <p>
        분류와 관련 글을 저장한 뒤 글을 검토·미리보기·게시합니다. 시리즈의 순서는 별도로 저장하고
        게시해야 전체 목차가 바뀝니다.
      </p>
      {error ? (
        <p role="alert">
          연결 상태를 확인하지 못했습니다. 연결이 없다는 뜻은 아닙니다. 최신 글과 시리즈를 다시
          확인하세요.
        </p>
      ) : !current ? (
        <p role="status">저장된 분류와 시리즈를 확인하고 있습니다.</p>
      ) : (
        <>
          <dl>
            <dt>저장한 분류</dt>
            <dd>
              {current.tags.join(" · ") || "분류 없음 — 아래 태그 편집에서 정할 수 있습니다."}
            </dd>
            <dt>저장한 관련 글</dt>
            <dd>
              {current.related.join(" · ") ||
                "연결 글 없음 — 아래 관련 글 편집에서 정할 수 있습니다."}
            </dd>
          </dl>
          {current.paths.length ? (
            <ul className={styles.list}>
              {current.paths.map((path) => {
                const working = path.steps.findIndex((step) => step.id === id);
                const published = path.publishedSteps.findIndex((step) => step.id === id);
                return (
                  <li key={path.id}>
                    <Link onNavigate={onNavigate} href={`/workspace/reading-paths/${path.id}`}>
                      {path.title} — 시리즈 순서 편집
                    </Link>
                    <p>
                      작업본:{" "}
                      {working < 0
                        ? "이 글이 제외되어 있습니다."
                        : `${working + 1} / ${path.steps.length}편`}
                    </p>
                    <p>
                      공개본:{" "}
                      {!path.published
                        ? "아직 게시하지 않은 시리즈입니다."
                        : !path.publicEligible
                          ? "공개 조건을 만족하지 않아 시리즈 전체가 숨겨져 있습니다."
                          : published < 0
                            ? "이 글이 아직 포함되지 않았습니다. 시리즈를 재게시하세요."
                            : `${published + 1} / ${path.publishedSteps.length}편`}
                    </p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>
              등록된 시리즈가 없습니다. 단독 글로 게시하거나 시리즈 관리에서 이 글을 추가하고 순서를
              정하세요.
            </p>
          )}
        </>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          onClick={() => {
            setConnections(undefined);
            setError(false);
            setReload((value) => value + 1);
          }}
        >
          연결 상태 다시 확인
        </button>
        <Link onNavigate={onNavigate} href="/workspace/reading-paths">
          시리즈 관리
        </Link>
        <Link onNavigate={onNavigate} href="/workspace/reading-paths/new">
          새 시리즈 만들기
        </Link>
      </div>
      <p>
        공개로 게시한 글은 Library·Index·검색·별자리에 표시됩니다. 링크 전용 글은 공개 목록에 나오지
        않습니다. 내부 지식 성숙도는 주제 분류나 시리즈 순서가 아닙니다.
      </p>
    </section>
  );
}
