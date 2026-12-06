"use client";

import { useEffect, useState } from "react";
import type { OwnerSession } from "../session-state";

type Analysis = {
  jobs: { scope: string; status: string; inputRevision: number; errorCode?: string }[];
  evidence: {
    scope: string;
    targetDocumentId: string;
    title: string;
    reason: string;
    suppressed: boolean;
  }[];
};
const statuses: Record<string, string> = {
  QUEUED: "연결 정리 대기",
  RUNNING: "연결 정리 중",
  SUCCEEDED: "연결 정리 완료",
  FAILED: "연결 정리 실패",
  SUPERSEDED: "이전 입력 또는 공개 중단으로 제외",
};

export function ConnectionAnalysis({
  id,
  session,
  dirty,
  disabled,
  onReload,
}: {
  id: string;
  session: OwnerSession;
  dirty: boolean;
  disabled: boolean;
  onReload: () => void;
}) {
  const [analysis, setAnalysis] = useState<Analysis>();
  const [message, setMessage] = useState<string>();
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/workspace/documents/${id}/connection-analysis`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const result: Analysis = await response.json();
        if (!controller.signal.aborted) {
          setAnalysis(result);
          setMessage(undefined);
        }
      } catch {
        if (!controller.signal.aborted)
          setMessage("연결 상태를 확인하지 못했습니다. 원고와 선택한 연결은 유지됩니다.");
      }
    }
    void load();
    const timer = setInterval(() => void load(), 2000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [id]);

  async function retry() {
    setPending(true);
    try {
      const response = await fetch(`/api/workspace/documents/${id}/connection-analysis/retry`, {
        method: "POST",
        headers: { [session.csrfHeaderName]: session.csrfToken },
      });
      if (!response.ok) throw new Error();
      setAnalysis(await response.json());
      setMessage("다시 정리합니다. 수동 지정과 제거 기록은 유지됩니다.");
    } catch {
      setMessage("재시도 요청을 처리하지 못했습니다. 로그인 상태를 확인해 주세요.");
    } finally {
      setPending(false);
    }
  }
  return (
    <section aria-label="자동 연결 상태">
      <p>
        저장한 본문 내부 링크와 공통 태그로 관련 글을 정리합니다. 수동 지정·제거가 우선하며 공개
        반영은 발행본을 기준으로 합니다.
      </p>
      <ul aria-label="작업본과 발행본 연결 상태">
        {analysis?.jobs.map((job) => (
          <li key={job.scope}>
            {job.scope === "WORKING" ? "작업본" : "발행본"} {job.inputRevision}판 ·{" "}
            {statuses[job.status] ?? "상태 확인 필요"}
          </li>
        ))}
      </ul>
      <details>
        <summary>자동 연결 근거와 제거 기록</summary>
        <ul>
          {analysis?.evidence.map((item) => (
            <li key={`${item.scope}:${item.targetDocumentId}`}>
              {item.scope === "WORKING" ? "작업본" : "발행본"} · {item.title} ·{" "}
              {(
                {
                  LINK: "본문 내부 링크",
                  TAG: "공통 태그",
                  MANUAL: "수동 지정",
                  REMOVED: "수동 제거",
                } as Record<string, string>
              )[item.reason] ?? "근거 확인 필요"}
              {item.suppressed ? " · 자동 연결 제외" : ""}
            </li>
          ))}
        </ul>
      </details>
      <button type="button" disabled={disabled || pending} onClick={() => void retry()}>
        연결 다시 분석
      </button>
      <button type="button" disabled={disabled || pending || dirty} onClick={onReload}>
        정리된 연결 목록 불러오기
      </button>
      {dirty && <p>선택한 연결을 저장하거나 되돌린 뒤 새 목록을 불러올 수 있습니다.</p>}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
