"use client";
import { useEffect, useState } from "react";
import styles from "./editor.module.css";
import type { OwnerSession } from "../session-state";
import type { WorkspaceDocumentSummary, PageResponse } from "../documents/document-types";
import type { ReadingStep, WorkspaceReadingPath } from "../../reading-paths/types";
export function ReadingPathEditor({
  owner,
  initial,
}: {
  owner: OwnerSession;
  initial?: WorkspaceReadingPath;
}) {
  const [path, setPath] = useState(initial);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [introduction, setIntroduction] = useState(initial?.introduction ?? "");
  const [audience, setAudience] = useState(initial?.audience ?? "");
  const [steps, setSteps] = useState<ReadingStep[]>(initial?.steps ?? []);
  const [page, setPage] = useState(0);
  const [candidates, setCandidates] = useState<PageResponse<WorkspaceDocumentSummary>>();
  const [candidateError, setCandidateError] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const dirty =
    title !== (path?.title ?? "") ||
    introduction !== (path?.introduction ?? "") ||
    audience !== (path?.audience ?? "") ||
    steps.map((s) => s.id).join() !== (path?.steps ?? []).map((s) => s.id).join();
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/workspace/documents?archive=ACTIVE&page=${page}&size=20`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return (await response.json()) as PageResponse<WorkspaceDocumentSummary>;
      })
      .then((result) => {
        if (!controller.signal.aborted) {
          setCandidates(result);
          setCandidateError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setCandidateError(true);
      });
    return () => controller.abort();
  }, [page]);
  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty]);
  async function save(action?: "archive") {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/workspace/reading-paths${path ? `/${path.id}` : ""}${action ? `/${action}` : ""}`,
        {
          method: action || !path ? "POST" : "PUT",
          cache: "no-store",
          headers: { "Content-Type": "application/json", [owner.csrfHeaderName]: owner.csrfToken },
          body: JSON.stringify(
            action
              ? { expectedRevisionNumber: path?.currentRevisionNumber }
              : {
                  title,
                  introduction,
                  audience,
                  documentIds: steps.map((step) => step.id),
                  expectedRevisionNumber: path?.currentRevisionNumber,
                }
          ),
        }
      );
      if (!response.ok) {
        if (response.status === 401 || response.status === 403)
          setMessage("로그인 권한을 다시 확인하세요. 입력은 이 화면에 유지됩니다.");
        else if (response.status === 409)
          setMessage("다른 탭에서 변경했다면 입력을 복사한 뒤 최신 화면을 다시 여세요.");
        else setMessage("저장할 수 없습니다. 제목과 내용의 길이, 글 순서를 확인하세요.");
        return;
      }
      const result = (await response.json()) as WorkspaceReadingPath;
      setPath(result);
      setTitle(result.title);
      setIntroduction(result.introduction);
      setAudience(result.audience);
      setSteps(result.steps);
      setMessage(action === "archive" ? "시리즈를 보관했습니다." : "시리즈를 저장했습니다.");
    } catch {
      setMessage(
        "연결에 실패했습니다. 입력은 유지됩니다. 작업 결과가 불확실하면 최신 화면에서 확인하세요."
      );
    } finally {
      setPending(false);
    }
  }
  function move(index: number, direction: number) {
    setSteps((current) => {
      const result = [...current];
      [result[index], result[index + direction]] = [result[index + direction], result[index]];
      return result;
    });
  }
  const disabled = pending || path?.archived;
  return (
    <section className={styles.editor}>
      <h1>{path ? "읽기 경로 편집" : "새 읽기 경로"}</h1>
      <p>독자는 순서대로 공개 글만 봅니다. 변경은 시리즈를 저장하면 반영됩니다.</p>
      {path?.publicEligible && path.slug && (
        <p>
          <a href={`/reading-paths/${path.slug}`}>공개 시리즈 보기</a>
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={disabled}>
          <legend>작업 중인 경로</legend>
          <label htmlFor="path-title">제목</label>
          <input
            id="path-title"
            required
            maxLength={200}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <label htmlFor="path-introduction">소개</label>
          <textarea
            id="path-introduction"
            maxLength={2000}
            value={introduction}
            onChange={(event) => setIntroduction(event.target.value)}
          />
          <label htmlFor="path-audience">권장 대상</label>
          <textarea
            id="path-audience"
            maxLength={1000}
            value={audience}
            onChange={(event) => setAudience(event.target.value)}
          />
          <h2>읽기 순서 ({steps.length}/50)</h2>
          <ol>
            {steps.map((step, index) => (
              <li key={step.id}>
                {step.title} · {step.publicEligible ? "공개 가능" : "미공개"}
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                  aria-label={`${step.title} 위로`}
                >
                  위로
                </button>
                <button
                  type="button"
                  disabled={index === steps.length - 1}
                  onClick={() => move(index, 1)}
                  aria-label={`${step.title} 아래로`}
                >
                  아래로
                </button>
                <button
                  type="button"
                  onClick={() => setSteps(steps.filter((item) => item.id !== step.id))}
                  aria-label={`${step.title} 제거`}
                >
                  제거
                </button>
              </li>
            ))}
          </ol>
          <h2>단계에 넣을 지식 글</h2>
          {candidateError ? (
            <p role="alert">후보를 불러오지 못했습니다. 로그인 상태를 확인하고 다시 열어 주세요.</p>
          ) : !candidates ? (
            <p>후보를 불러오는 중입니다.</p>
          ) : (
            <>
              <ul>
                {candidates.items
                  .filter((item) => item.type === "KNOWLEDGE")
                  .map((item) => (
                    <li key={item.id}>
                      {item.title} · {item.lifecycle}/{item.visibility}{" "}
                      <button
                        type="button"
                        disabled={steps.length >= 50 || steps.some((step) => step.id === item.id)}
                        onClick={() =>
                          setSteps([
                            ...steps,
                            {
                              id: item.id,
                              title: item.title,
                              slug: null,
                              lifecycle: item.lifecycle,
                              visibility: item.visibility,
                              publicEligible:
                                item.lifecycle === "PUBLISHED" && item.visibility === "PUBLIC",
                            },
                          ])
                        }
                      >
                        추가: {item.title}
                      </button>
                    </li>
                  ))}
              </ul>
              <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>
                후보 이전 페이지
              </button>
              <button
                type="button"
                disabled={page + 1 >= candidates.totalPages}
                onClick={() => setPage(page + 1)}
              >
                후보 다음 페이지
              </button>
            </>
          )}
          <button type="submit">시리즈 저장</button>
        </fieldset>
      </form>
      {path && !path.archived && (
        <button type="button" disabled={pending || dirty} onClick={() => void save("archive")}>
          보관
        </button>
      )}
      {path?.archived && <p>보관된 경로입니다. 수정할 수 없습니다.</p>}
      <p role="status">{message}</p>
      {dirty && <p>저장하지 않은 변경이 있습니다. 이동 전 저장하세요.</p>}
      {path && (
        <p>
          <a href={`/workspace/reading-paths/${path.id}`}>저장된 최신 경로 열기</a>
        </p>
      )}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Full navigation honors unsaved-change warning. */}
      <a href="/workspace/reading-paths">읽기 경로 관리 목록</a>
    </section>
  );
}
