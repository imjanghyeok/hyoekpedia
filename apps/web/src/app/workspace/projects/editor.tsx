"use client";
import { useEffect, useState } from "react";
import type { OwnerSession } from "../session-state";
import type { WorkspaceProject } from "./types";
import styles from "./editor.module.css";
const fields = (project?: WorkspaceProject) => ({
  name: project?.name ?? "",
  slug: project?.slug ?? "",
  summary: project?.summary ?? "",
  roleDescription: project?.roleDescription ?? "",
  periodStart: project?.periodStart ?? "",
  periodEnd: project?.periodEnd ?? "",
  repositoryUrl: project?.repositoryUrl ?? "",
  visibility: project?.visibility ?? "PRIVATE",
});
export function ProjectEditor({
  owner,
  initial,
}: {
  owner: OwnerSession;
  initial?: WorkspaceProject;
}) {
  const [project, setProject] = useState(initial);
  const [draft, setDraft] = useState(fields(initial));
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const dirty = JSON.stringify(draft) !== JSON.stringify(fields(project));
  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty]);
  async function save(archive = false) {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/workspace/projects${project ? `/${project.id}` : ""}${archive ? "/archive" : ""}`,
        {
          method: archive || !project ? "POST" : "PUT",
          cache: "no-store",
          headers: { "Content-Type": "application/json", [owner.csrfHeaderName]: owner.csrfToken },
          body: JSON.stringify(
            archive
              ? { expectedRevisionNumber: project?.currentRevisionNumber }
              : {
                  ...draft,
                  periodStart: draft.periodStart || null,
                  periodEnd: draft.periodEnd || null,
                  repositoryUrl: draft.repositoryUrl || null,
                  expectedRevisionNumber: project?.currentRevisionNumber,
                }
          ),
        }
      );
      if (!response.ok) {
        setMessage(
          response.status === 409
            ? "다른 변경과 충돌했거나 공개 주소가 사용 중입니다. 입력을 보존했으니 최신 상태를 확인하세요."
            : response.status === 401 || response.status === 403
              ? "로그인을 다시 확인하세요. 입력은 이 화면에 유지됩니다."
              : "이름·역할·기간·저장소 주소를 확인하세요. 저장하지 못했습니다."
        );
        return;
      }
      const result = (await response.json()) as WorkspaceProject;
      setProject(result);
      setDraft(fields(result));
      setMessage(
        archive
          ? "프로젝트를 보관했습니다."
          : "프로젝트 작업본을 저장했습니다. 공개 페이지에 자동 게시되지 않습니다."
      );
    } catch {
      setMessage(
        "연결에 실패했습니다. 입력은 유지됩니다. 다시 만들기 전에 최신 목록에서 결과를 확인하세요."
      );
    } finally {
      setPending(false);
    }
  }
  const set = (key: keyof typeof draft, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));
  return (
    <section className={styles.editor}>
      <h1>{project ? "프로젝트 편집" : "새 프로젝트"}</h1>
      <p>
        목적과 맡은 역할을 직접 기록합니다. 링크나 공개 분류만으로 성과가 검증되거나 프로젝트가
        발행되지는 않습니다.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={pending || project?.archived}>
          <legend>프로젝트 작업본</legend>
          <label htmlFor="project-name">이름</label>
          <input
            id="project-name"
            required
            maxLength={200}
            value={draft.name}
            onChange={(e) => set("name", e.target.value)}
          />
          <label htmlFor="project-slug">고정 주소</label>
          <input
            id="project-slug"
            required
            maxLength={120}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            disabled={!!project}
            value={draft.slug}
            onChange={(e) => set("slug", e.target.value)}
          />
          <p>영문 소문자·숫자·하이픈을 사용합니다. 처음 저장한 뒤에는 변경할 수 없습니다.</p>
          <label htmlFor="project-summary">목적과 요약</label>
          <textarea
            id="project-summary"
            maxLength={2000}
            value={draft.summary}
            onChange={(e) => set("summary", e.target.value)}
          />
          <label htmlFor="project-role">맡은 역할</label>
          <textarea
            id="project-role"
            required
            maxLength={2000}
            value={draft.roleDescription}
            onChange={(e) => set("roleDescription", e.target.value)}
          />
          <label htmlFor="project-start">시작일</label>
          <input
            id="project-start"
            type="date"
            value={draft.periodStart}
            onChange={(e) => set("periodStart", e.target.value)}
          />
          <label htmlFor="project-end">종료일</label>
          <input
            id="project-end"
            type="date"
            min={draft.periodStart || undefined}
            value={draft.periodEnd}
            onChange={(e) => set("periodEnd", e.target.value)}
          />
          <label htmlFor="project-repository">GitHub 저장소 주소 (선택)</label>
          <input
            id="project-repository"
            type="url"
            maxLength={2048}
            placeholder="https://github.com/owner/repository"
            value={draft.repositoryUrl}
            onChange={(e) => set("repositoryUrl", e.target.value)}
          />
          <p>
            저장소 내용을 가져오지 않으며 공개 저장소라고 추정하지 않습니다. 토큰이나 query를
            포함하지 마세요.
          </p>
          <label htmlFor="project-visibility">공개 대상 분류</label>
          <select
            id="project-visibility"
            value={draft.visibility}
            onChange={(e) => set("visibility", e.target.value)}
          >
            <option value="PRIVATE">비공개</option>
            <option value="PUBLIC">공개 검토 대상</option>
          </select>
          <p>실제 공개는 이후 명시 발행 절차를 통해 결정합니다.</p>
          <button type="submit">프로젝트 저장</button>
          {project && (
            <button type="button" disabled={dirty} onClick={() => void save(true)}>
              프로젝트 보관
            </button>
          )}
        </fieldset>
      </form>
      {project?.archived && <p>보관된 프로젝트입니다. 편집할 수 없습니다.</p>}
      <p role="status">{message}</p>
      {dirty && <p>저장하지 않은 변경이 있습니다.</p>}
      {project && (
        <p>
          <a href={`/workspace/projects/${project.id}`}>저장된 프로젝트 열기</a>
          <br />
          <a href={`/workspace/projects/${project.id}/knowledge`}>적용 지식 관리</a>
          <br />
          <a href={`/workspace/projects/${project.id}/publication`}>공개 미리보기와 발행</a>
        </p>
      )}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Full navigation honors unsaved-change warning. */}
      <a href="/workspace/projects">프로젝트 관리 목록</a>
    </section>
  );
}
