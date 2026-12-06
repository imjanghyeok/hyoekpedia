"use client";
import { useEffect, useState } from "react";
import type { OwnerSession } from "../session-state";
import type { WorkspaceProject } from "./types";
import styles from "./editor.module.css";
type Knowledge = {
  id: string;
  title: string;
  visibility: string;
  lifecycle: string;
};
export type ProjectKnowledge = {
  project: WorkspaceProject;
  knowledge: { documentId: string; document: Knowledge | null }[];
};
export function ProjectKnowledgeEditor({
  owner,
  initial,
}: {
  owner: OwnerSession;
  initial: ProjectKnowledge;
}) {
  const [saved, setSaved] = useState(initial);
  const [selected, setSelected] = useState(initial.knowledge.map((s) => s.documentId));
  const [known, setKnown] = useState<Record<string, Knowledge>>(
    Object.fromEntries(
      initial.knowledge.filter((s) => s.document).map((s) => [s.documentId, s.document!])
    )
  );
  const [items, setItems] = useState<Knowledge[]>([]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(0);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const dirty =
    JSON.stringify(selected) !== JSON.stringify(saved.knowledge.map((s) => s.documentId));
  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty]);
  async function search(nextPage = 0) {
    setPending(true);
    try {
      const response = await fetch(
        `/api/workspace/documents?${new URLSearchParams({ q: query, page: String(nextPage), size: "20", type: "KNOWLEDGE" })}`,
        { cache: "no-store" }
      );
      if (!response.ok) throw Error();
      const data = (await response.json()) as { items: Knowledge[]; totalPages: number };
      setItems(data.items);
      setKnown((old) => ({ ...old, ...Object.fromEntries(data.items.map((s) => [s.id, s])) }));
      setPage(nextPage);
      setPages(data.totalPages);
      setMessage("");
    } catch {
      setMessage("지식 목록을 불러오지 못했습니다. 선택을 유지했습니다.");
    } finally {
      setPending(false);
    }
  }
  async function synchronize(save: boolean) {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(`/api/workspace/projects/${saved.project.id}/knowledge`, {
        method: save ? "PUT" : "GET",
        cache: "no-store",
        ...(save
          ? {
              headers: {
                "Content-Type": "application/json",
                [owner.csrfHeaderName]: owner.csrfToken,
              },
              body: JSON.stringify({
                expectedRevisionNumber: saved.project.currentRevisionNumber,
                documentIds: selected,
              }),
            }
          : {}),
      });
      if (!response.ok) {
        setMessage(
          response.status === 409
            ? "다른 변경과 충돌했습니다. 선택을 유지했으니 최신 저장 상태를 확인하세요."
            : response.status === 401 || response.status === 403
              ? "로그인을 확인하세요. 선택을 유지했습니다."
              : "저장하지 못했습니다. 삭제된 지식 연결을 해제하고 다시 확인하세요."
        );
        return;
      }
      const data = (await response.json()) as ProjectKnowledge;
      setSaved(data);
      setKnown((old) => ({
        ...old,
        ...Object.fromEntries(
          data.knowledge.filter((s) => s.document).map((s) => [s.documentId, s.document!])
        ),
      }));
      if (save) setSelected(data.knowledge.map((s) => s.documentId));
      setMessage(
        save
          ? "프로젝트 지식 연결을 저장했습니다. 주장 검증이나 공개 승인이 아닙니다."
          : "최신 저장 상태를 확인했습니다. 현재 선택은 유지했습니다."
      );
    } catch {
      setMessage("연결에 실패했습니다. 현재 선택을 유지했습니다.");
    } finally {
      setPending(false);
    }
  }
  function move(index: number, delta: number) {
    setSelected((old) => {
      const next = [...old];
      [next[index], next[index + delta]] = [next[index + delta], next[index]];
      return next;
    });
  }
  return (
    <section className={styles.editor}>
      <h1>{saved.project.name}: 프로젝트 지식</h1>
      <p>
        프로젝트에서 적용한 지식을 연결합니다. 이 관계는 성과 검증이 아닙니다. 프로젝트를 명시
        발행한 뒤 양쪽이 공개된 경우에만 독자에게 보입니다.
      </p>
      <p role="status">{message}</p>
      <button disabled={pending} onClick={() => void synchronize(false)}>
        최신 저장 상태 확인
      </button>
      <fieldset disabled={pending || saved.project.archived}>
        <legend>연결할 지식 선택</legend>
        <label htmlFor="project-document-search">지식 검색어</label>
        <input
          id="project-document-search"
          maxLength={200}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button onClick={() => void search()}>지식 찾기</button>
        <ul>
          {items.map((document) => (
            <li key={document.id}>
              {document.title} · {document.visibility} · {document.lifecycle}
              <button
                disabled={selected.includes(document.id) || selected.length >= 50}
                onClick={() => setSelected((old) => [...old, document.id])}
              >
                연결 {document.title}
              </button>
            </li>
          ))}
        </ul>
        {pages > 1 && (
          <p>
            <button disabled={page === 0} onClick={() => void search(page - 1)}>
              이전 지식 목록
            </button>
            {page + 1} / {pages}
            <button disabled={page + 1 >= pages} onClick={() => void search(page + 1)}>
              다음 지식 목록
            </button>
          </p>
        )}
        <h2>선택한 지식 ({selected.length}/50)</h2>
        <ol>
          {selected.map((id, index) => {
            const document = known[id];
            const missing = saved.knowledge.some((s) => s.documentId === id && !s.document);
            return (
              <li key={id}>
                <span>{document?.title ?? "보관되었거나 접근할 수 없는 지식"}</span>
                {missing ? (
                  <p>원본에 접근할 수 없습니다. 연결 해제 후 다른 변경을 저장하세요.</p>
                ) : (
                  document && (
                    <p>
                      {document.visibility} · {document.lifecycle}{" "}
                      <a
                        href={`/workspace/documents/${id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        원본 분류 확인
                      </a>
                    </p>
                  )
                )}
                <button
                  disabled={index === 0}
                  aria-label={`위로 ${document?.title ?? index + 1}`}
                  onClick={() => move(index, -1)}
                >
                  위로
                </button>
                <button
                  disabled={index + 1 === selected.length}
                  aria-label={`아래로 ${document?.title ?? index + 1}`}
                  onClick={() => move(index, 1)}
                >
                  아래로
                </button>
                <button
                  aria-label={`연결 해제 ${document?.title ?? index + 1}`}
                  onClick={() => setSelected((old) => old.filter((value) => value !== id))}
                >
                  연결 해제
                </button>
              </li>
            );
          })}
        </ol>
        {dirty && (
          <aside>
            <p>
              최신 저장 연결:{" "}
              {saved.knowledge.map((s) => s.document?.title ?? "삭제된 지식").join(", ") || "없음"}
            </p>
            <button onClick={() => setSelected(saved.knowledge.map((s) => s.documentId))}>
              최신 저장 선택 적용
            </button>
          </aside>
        )}
        <button onClick={() => void synchronize(true)}>프로젝트 지식 저장</button>
      </fieldset>
      <a href={`/workspace/projects/${saved.project.id}`}>프로젝트로 돌아가기</a>
      <p>
        <a href="/workspace/documents" target="_blank" rel="noopener noreferrer">
          지식 관리
        </a>{" "}
      </p>
    </section>
  );
}
