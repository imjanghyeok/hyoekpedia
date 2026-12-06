"use client";
import { useState } from "react";
import type { OwnerSession } from "../session-state";
import type { WorkspaceProject } from "./types";
import type { PublicProject } from "../../projects/types";
import { ProjectView } from "../../projects/project-view";
import styles from "./editor.module.css";
type Preview = {
  project: PublicProject;
  expectedRevisionNumber: number;
  fingerprint: string;
  warnings: string[];
};
export function ProjectPublisher({
  owner,
  initial,
}: {
  owner: OwnerSession;
  initial: WorkspaceProject;
}) {
  const [project, setProject] = useState(initial);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [attests, setAttests] = useState(false);
  const [active, setActive] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function refresh() {
    setPending(true);
    setPreview(null);
    setAttests(false);
    setMessage("");
    try {
      const root = `/api/workspace/projects/${project.id}`;
      const [current, state, candidate] = await Promise.all([
        fetch(root, { cache: "no-store" }),
        fetch(root + "/publication", { cache: "no-store" }),
        fetch(root + "/publication-preview", { cache: "no-store" }),
      ]);
      if (!current.ok || !state.ok) throw Error();
      setProject((await current.json()) as WorkspaceProject);
      setActive((await state.json()).active);
      if (candidate.ok) setPreview((await candidate.json()) as Preview);
      else
        setMessage(
          candidate.status === 409
            ? "먼저 프로젝트를 공개 검토 대상으로 분류하세요. 보관한 프로젝트는 발행할 수 없습니다."
            : "미리보기를 불러오지 못했습니다. 다시 확인하세요."
        );
    } catch {
      setMessage("연결 또는 권한을 확인하세요. 발행하지 않았습니다.");
    } finally {
      setPending(false);
    }
  }
  async function command(publish: boolean) {
    if (publish && (!preview || !attests)) return;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/workspace/projects/${project.id}/${publish ? "publish" : "unpublish"}`,
        {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json", [owner.csrfHeaderName]: owner.csrfToken },
          body: JSON.stringify(
            publish
              ? {
                  expectedRevisionNumber: preview!.expectedRevisionNumber,
                  fingerprint: preview!.fingerprint,
                  ownerAttestsPublic: attests,
                }
              : { expectedRevisionNumber: project.currentRevisionNumber }
          ),
        }
      );
      if (!response.ok) {
        setMessage(
          response.status === 409
            ? "프로젝트 또는 원본이 바뀌었습니다. 최신 미리보기를 다시 확인해야 합니다."
            : "발행 상태를 변경하지 못했습니다. 로그인과 확인 항목을 확인하세요."
        );
        setAttests(false);
        return;
      }
      setActive((await response.json()).active);
      setPreview(null);
      setAttests(false);
      const current = await fetch(`/api/workspace/projects/${project.id}`, { cache: "no-store" });
      if (current.ok) setProject((await current.json()) as WorkspaceProject);
      setMessage(
        publish
          ? "확인한 공개본을 발행했습니다."
          : "공개를 취소했습니다. 분류를 되돌려도 자동으로 다시 공개되지 않습니다."
      );
    } catch {
      setMessage("연결에 실패했습니다. 자동 재시도하지 않고 최신 발행 상태를 먼저 확인하세요.");
    } finally {
      setPending(false);
    }
  }
  return (
    <section className={styles.editor}>
      <h1>프로젝트 공개 검토</h1>
      <p>
        작업본 편집과 실제 발행은 다릅니다. 원본과 조건·한계, 저장소 공개 안전성을 직접 확인한
        뒤에만 발행하세요.
      </p>
      <p>
        발행 상태: {active === null ? "최신 상태 확인 필요" : active ? "공개 중" : "공개하지 않음"}
      </p>
      <p role="status">{message}</p>
      <button disabled={pending} onClick={() => void refresh()}>
        최신 공개 미리보기
      </button>
      <button disabled={pending || active !== true} onClick={() => void command(false)}>
        프로젝트 공개 취소
      </button>
      {preview && (
        <>
          <aside>
            {preview.warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
          </aside>
          <ProjectView project={preview.project} />
          <label>
            <input
              type="checkbox"
              disabled={pending}
              checked={attests}
              onChange={(e) => setAttests(e.target.checked)}
            />
            프로젝트 소개와 저장소 링크를 공개해도 되는지 확인했습니다.
          </label>
          <button disabled={pending || !attests} onClick={() => void command(true)}>
            확인한 프로젝트 발행
          </button>
        </>
      )}
      <p>
        <a href={`/workspace/projects/${project.id}`}>작업본 편집으로</a> ·{" "}
        <a href={`/projects/${project.slug}`} target="_blank" rel="noopener noreferrer">
          공개 주소 확인
        </a>
      </p>
    </section>
  );
}
