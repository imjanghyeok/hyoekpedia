"use client";

import { MotionPlayer } from "../../../components/visual-motion/motion-player";
import { useEffect, useState } from "react";
import type { OwnerSession } from "../session-state";
import type { WorkspaceVisualProject } from "./visual-project-types";
import type { VisualPublicationState, VisualReview } from "../../visuals/visual-types";
import { VisualDownloadButtons } from "../../visuals/visual-download-buttons";
import styles from "./visual-explanations.module.css";

type Selection = { sceneIndex: number; caption: string; transcript: string };
export function VisualPublication({
  project,
  owner,
  dirty,
  disabled,
  onPendingChange,
  onDirtyChange,
}: {
  project: WorkspaceVisualProject;
  owner: OwnerSession;
  dirty: boolean;
  disabled: boolean;
  onPendingChange: (pending: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [state, setState] = useState<VisualPublicationState>();
  const [reload, setReload] = useState(0);
  const [uncertain, setUncertain] = useState(false);
  const [metadataDirty, setMetadataDirty] = useState(false);
  useEffect(() => {
    onDirtyChange(metadataDirty);
  }, [metadataDirty, onDirtyChange]);
  const [session, setSession] = useState(owner);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [slug, setSlug] = useState("");
  const [scenes, setScenes] = useState<Selection[]>([
    { sceneIndex: 0, caption: "", transcript: "" },
  ]);
  const [review, setReview] = useState<VisualReview>();
  const [loadedImages, setLoadedImages] = useState<number[]>([]);
  const [attested, setAttested] = useState(false);
  const base = `/api/workspace/visual-projects/${project.id}/publication`;
  useEffect(() => {
    const controller = new AbortController();
    void fetch(base, {
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
    })
      .then(async (response) => {
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) setSessionExpired(true);
          throw new Error();
        }
        const result = (await response.json()) as VisualPublicationState;
        if (!controller.signal.aborted) {
          setState(result);
          setUncertain(false);
          if (result.slug) setSlug(result.slug);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage("공개 상태를 불러오지 못했습니다. 입력을 유지한 채 다시 조회하세요.");
      });
    return () => controller.abort();
  }, [base, reload]);
  function invalidate() {
    setReview(undefined);
    setLoadedImages([]);
    setAttested(false);
  }
  function editMetadata() {
    setMetadataDirty(true);
    invalidate();
  }
  function changeScene(index: number, change: Partial<Selection>) {
    editMetadata();
    setScenes((items) =>
      items.map((item, position) => (position === index ? { ...item, ...change } : item))
    );
  }
  function move(index: number, offset: number) {
    editMetadata();
    setScenes((items) => {
      const next = [...items];
      [next[index], next[index + offset]] = [next[index + offset], next[index]];
      return next;
    });
  }
  async function refreshSession() {
    try {
      const response = await fetch("/api/workspace/owner", {
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error();
      const next = (await response.json()) as OwnerSession;
      if (next.provider !== owner.provider || next.providerId !== owner.providerId)
        throw new Error();
      setSession(next);
      setSessionExpired(false);
      setMessage("세션을 확인했습니다. 입력은 그대로입니다.");
      setReload((value) => value + 1);
    } catch {
      setMessage("같은 소유자로 다시 로그인한 뒤 세션을 확인하세요. 입력은 그대로 유지됩니다.");
    }
  }
  async function command(action: "review" | "publish" | "unpublish") {
    if (!state || pending || disabled || sessionExpired || uncertain) return;
    if (action !== "unpublish" && dirty) return;
    if (
      action === "publish" &&
      (!review ||
        !attested ||
        loadedImages.length !== review.scenes.length ||
        review.projectRevisionNumber !== project.currentRevisionNumber)
    )
      return;
    setPending(true);
    onPendingChange(true);
    setMessage("");
    try {
      const payload =
        action === "review"
          ? {
              expectedProjectRevisionNumber: project.currentRevisionNumber,
              revisionNumber: project.currentRevisionNumber,
              title,
              summary,
              slug,
              visibility: "PUBLIC",
              scenes,
            }
          : action === "publish"
            ? {
                reviewId: review!.reviewId,
                expectedPublicationRevisionNumber: state.publicationRevisionNumber,
              }
            : {
                expectedPublicationRevisionNumber: state.publicationRevisionNumber,
              };
      const response = await fetch(`${base}/${action}`, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
        headers: {
          "Content-Type": "application/json",
          [session.csrfHeaderName]: session.csrfToken,
        },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const error = (await response.json().catch(() => ({}))) as {
          code?: string;
        };
        if (response.status === 401 || response.status === 403) setSessionExpired(true);
        setMessage(
          error.code === "INVALID_STRUCTURE"
            ? "장면 텍스트와 상자 크기·요소 제한을 조정하고 저장한 뒤 다시 검토하세요."
            : response.status === 409
              ? "원본 또는 공개 상태가 변경됐거나 검토본을 다시 사용할 수 없습니다. 최신 공개 상태와 원본을 확인하고 새로 검토하세요. 입력은 보존됩니다."
              : "요청을 완료하지 못했습니다. 제목·설명·장면 선택과 로그인 상태를 확인하세요. 입력은 보존됩니다."
        );
        if (action === "publish") invalidate();
        return;
      }
      if (action === "review") {
        setReview((await response.json()) as VisualReview);
        setLoadedImages([]);
        setAttested(false);
        setMessage("검토본을 만들었습니다. 그림과 모든 설명을 확인한 뒤 별도로 발행하세요.");
      } else {
        setState((await response.json()) as VisualPublicationState);
        if (action === "publish") setMetadataDirty(false);
        invalidate();
        setMessage(
          action === "publish"
            ? "검토한 snapshot을 명시적으로 발행했습니다."
            : "모든 공개 snapshot과 문서 삽입을 철회했습니다. 이미 내려받은 파일은 회수되지 않습니다."
        );
      }
    } catch {
      if (action !== "review") setUncertain(true);
      setMessage(
        "응답을 확인하지 못했습니다. 입력은 유지됩니다. 재시도 전에 공개 상태를 다시 조회하세요."
      );
      if (action === "publish") invalidate();
    } finally {
      setPending(false);
      onPendingChange(false);
    }
  }
  const locked = disabled || pending || sessionExpired || !state || uncertain;
  const currentReview =
    review && review.projectRevisionNumber === project.currentRevisionNumber && !dirty;
  return (
    <section className={styles.sceneExport} aria-labelledby="visual-publication-heading">
      <h2 id="visual-publication-heading">시각화 검토와 공개</h2>
      <p>
        원본은 비공개로 유지됩니다. 저장된 revision {project.currentRevisionNumber}의 선택 장면과
        설명을 검토해 별도 snapshot을 발행합니다.
      </p>
      {state && (
        <p>
          공개 상태 revision {state.publicationRevisionNumber}:{" "}
          {state.currentSnapshot ? `${state.visibility} · ${state.slug}` : "미공개"}.{" "}
          {state.slug && `고정 주소: ${state.slug}`}
        </p>
      )}
      <button
        type="button"
        disabled={pending || disabled}
        onClick={() => {
          invalidate();
          setReload((value) => value + 1);
        }}
      >
        최신 공개 상태 조회
      </button>
      {sessionExpired && (
        <p>
          <a href="/login" target="_blank" rel="noopener noreferrer">
            새 탭에서 로그인
          </a>{" "}
          <button type="button" onClick={() => void refreshSession()}>
            세션 확인
          </button>
        </p>
      )}
      {dirty && (
        <p role="status">
          미저장 원본을 먼저 저장한 뒤 검토하세요. 공개 철회는 편집 내용을 저장하지 않습니다.
        </p>
      )}
      <fieldset disabled={locked}>
        <legend>공개할 설명과 장면 순서</legend>
        <label>
          공개 시각화 제목
          <input
            maxLength={200}
            value={title}
            onChange={(event) => {
              editMetadata();
              setTitle(event.target.value);
            }}
          />
        </label>
        <label>
          그림 전체 요약
          <textarea
            maxLength={2000}
            value={summary}
            onChange={(event) => {
              editMetadata();
              setSummary(event.target.value);
            }}
          />
        </label>
        <label>
          시각화 공개 주소
          <input
            maxLength={120}
            value={slug}
            disabled={Boolean(state?.slug)}
            onChange={(event) => {
              editMetadata();
              setSlug(event.target.value);
            }}
          />
        </label>
        <ol>
          {scenes.map((item, index) => (
            <li key={index}>
              <label>
                공개 장면 {index + 1}
                <select
                  value={item.sceneIndex}
                  onChange={(event) =>
                    changeScene(index, {
                      sceneIndex: Number(event.target.value),
                    })
                  }
                >
                  {project.scenes.map((_, sceneIndex) => (
                    <option key={sceneIndex} value={sceneIndex}>
                      저장 장면 {sceneIndex + 1}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                장면 {index + 1} 캡션
                <input
                  maxLength={500}
                  value={item.caption}
                  onChange={(event) => changeScene(index, { caption: event.target.value })}
                />
              </label>
              <label>
                장면 {index + 1} 텍스트 설명
                <textarea
                  maxLength={5000}
                  value={item.transcript}
                  onChange={(event) => changeScene(index, { transcript: event.target.value })}
                />
              </label>
              <button type="button" disabled={index === 0} onClick={() => move(index, -1)}>
                장면 {index + 1} 위로
              </button>
              <button
                type="button"
                disabled={index === scenes.length - 1}
                onClick={() => move(index, 1)}
              >
                장면 {index + 1} 아래로
              </button>
              <button
                type="button"
                onClick={() => {
                  editMetadata();
                  setScenes((items) => items.filter((_, position) => position !== index));
                }}
              >
                장면 {index + 1} 제외
              </button>
            </li>
          ))}
        </ol>
        <button
          type="button"
          disabled={scenes.length >= Math.min(10, project.scenes.length)}
          onClick={() => {
            editMetadata();
            const next = project.scenes.findIndex(
              (_, index) => !scenes.some((item) => item.sceneIndex === index)
            );
            setScenes((items) => [...items, { sceneIndex: next, caption: "", transcript: "" }]);
          }}
        >
          공개 장면 추가
        </button>
        <button
          type="button"
          disabled={
            dirty ||
            !title.trim() ||
            !summary.trim() ||
            !slug ||
            !scenes.length ||
            new Set(scenes.map((item) => item.sceneIndex)).size !== scenes.length ||
            scenes.some((item) => !item.caption.trim() || !item.transcript.trim())
          }
          onClick={() => void command("review")}
        >
          저장본으로 공개 검토본 만들기
        </button>
      </fieldset>
      {review && (
        <section aria-label="발행 전 검토본">
          <h3>{review.title}</h3>
          <p>{review.summary}</p>
          <p>
            {review.visibility} · /visuals/{review.slug} · {review.rendererVersion} · revision{" "}
            {review.revisionNumber}
          </p>
          {!currentReview && (
            <p role="status">원본이 바뀌었습니다. 저장 후 새 검토본을 만드세요.</p>
          )}
          {review.scenes.map((item) => (
            <figure key={`${review.reviewId}:${item.position}`}>
              <MotionPlayer
                motion={item.motion}
                interactions={item.interactions}
                plots={item.plots}
                viewportHeight={item.contentHeight ?? 1920}
                simulations={item.simulations}
                zoomable
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.imageUrl}
                  width={1080}
                  height={1920}
                  alt={item.caption}
                  onLoad={() =>
                    setLoadedImages((items) =>
                      items.includes(item.position) ? items : [...items, item.position]
                    )
                  }
                  onError={() =>
                    setMessage(
                      "검토 그림을 불러오지 못했습니다. 새 검토본을 만들기 전에 접근 상태를 확인하세요."
                    )
                  }
                />
              </MotionPlayer>
              <figcaption>{item.caption}</figcaption>
              <p style={{ whiteSpace: "pre-wrap" }}>{item.transcript}</p>
              <VisualDownloadButtons svgUrl={item.imageUrl} disabled={locked || !currentReview} />
            </figure>
          ))}
          <label>
            <input
              type="checkbox"
              checked={attested}
              disabled={locked || !currentReview || loadedImages.length !== review.scenes.length}
              onChange={(event) => setAttested(event.target.checked)}
            />
            그림·흐름 모션·캡션·텍스트 설명과 공개 범위를 확인했고 공개해도 안전합니다.
          </label>
          <button
            type="button"
            disabled={
              locked || !currentReview || !attested || loadedImages.length !== review.scenes.length
            }
            onClick={() => void command("publish")}
          >
            검토한 시각화 발행
          </button>
        </section>
      )}
      {state?.currentSnapshot && (
        <>
          <p>
            <a href={`/visuals/${state.slug}`} target="_blank" rel="noopener noreferrer">
              현재 공개 시각화 보기
            </a>
          </p>
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              if (
                window.confirm(
                  "모든 공개 버전과 문서 삽입을 철회할까요? 이미 받은 파일은 회수되지 않습니다."
                )
              )
                void command("unpublish");
            }}
          >
            시각화 전체 공개 철회
          </button>
        </>
      )}
      {metadataDirty && (
        <>
          <p>공개 설명 입력이 아직 발행되지 않았습니다. 이 탭을 닫으면 복구할 수 없습니다.</p>
          <button
            type="button"
            disabled={pending || disabled}
            onClick={() => {
              if (
                !window.confirm(
                  "공개 설명 입력을 버릴까요? 저장된 원본과 공개 snapshot은 바뀌지 않습니다."
                )
              )
                return;
              setTitle("");
              setSummary("");
              setSlug(state?.slug ?? "");
              setScenes([{ sceneIndex: 0, caption: "", transcript: "" }]);
              invalidate();
              setMetadataDirty(false);
            }}
          >
            공개 설명 입력 버리기
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
