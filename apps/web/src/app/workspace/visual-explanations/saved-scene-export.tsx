"use client";

import { useEffect, useState } from "react";
import { SavedMotionExport } from "./saved-motion-export";
import { VisualDownloadButtons } from "../../visuals/visual-download-buttons";
import type { WorkspaceVisualProject } from "./visual-project-types";
import styles from "./visual-explanations.module.css";

export function SavedSceneExport({
  project,
  dirty,
  disabled,
}: {
  project: WorkspaceVisualProject;
  dirty: boolean;
  disabled: boolean;
}) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [request, setRequest] = useState(0);
  const [imageReady, setImageReady] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [message, setMessage] = useState("");
  const [frameMode, setFrameMode] = useState(false);
  const [timeInput, setTimeInput] = useState("0");
  const duration = project.scenes[sceneIndex]?.durationMillis ?? 0;
  const validTime = /^(0|[1-9][0-9]*)$/.test(timeInput) && Number(timeInput) <= duration;
  function resetPreview() {
    setRequest(0);
    setState("idle");
    setImageReady(false);
    setMessage("");
  }
  const svgUrl = `/api/workspace/visual-projects/${project.id}/revisions/${project.currentRevisionNumber}/scenes/${sceneIndex}/${frameMode ? `frame.svg?timeMillis=${timeInput}` : "export.svg"}`;
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    void fetch(svgUrl, {
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
    })
      .then(async (response) => {
        if (!response.ok) {
          const error = (await response.json().catch(() => ({}))) as { code?: string };
          if (controller.signal.aborted) return;
          setState("failed");
          setMessage(
            response.status === 401 || response.status === 403
              ? "로그인 상태를 확인한 뒤 다시 시도하세요. 편집 중인 내용은 그대로 유지됩니다."
              : error.code === "INVALID_STRUCTURE"
                ? "이 장면은 정적 그림으로 만들 수 없습니다. 텍스트가 상자 안에 들어가도록 크기·내용을 조정하고 저장한 뒤 다시 시도하세요. 요소 수나 출력 크기 제한도 확인하세요."
                : "저장된 장면을 불러오지 못했습니다. 접근 상태를 확인하고 다시 시도하세요."
          );
          return;
        }
        if (response.headers.get("Content-Type")?.split(";")[0].trim() !== "image/svg+xml")
          throw new Error();
        if (!controller.signal.aborted) setState("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState("failed");
          setMessage("미리보기를 불러오지 못했습니다. 편집 내용은 유지됩니다. 다시 시도하세요.");
        }
      });
    return () => controller.abort();
  }, [svgUrl, request]);
  function preview() {
    setImageReady(false);
    setMessage("");
    setState("loading");
    setRequest((value) => value + 1);
  }
  return (
    <section aria-labelledby="saved-scene-export-heading" className={styles.sceneExport}>
      <h2 id="saved-scene-export-heading">저장된 장면 내보내기</h2>
      <p>
        저장본 {project.currentRevisionNumber}에서 참고 그림 또는 재생 시점의 한 프레임을
        선택합니다. 숨긴 항목과 편집 선택 표시는 제외합니다. 프레임은 모션·효과의 해당 시점과 실험의
        계산 단계를 보여주며, 코드 실험은 실행하지 않습니다.
      </p>
      {dirty && (
        <p role="status">
          미저장 편집은 이 미리보기와 파일에 포함되지 않습니다. 최신 편집을 내보내려면 먼저
          저장하세요.
        </p>
      )}
      <label>
        내보낼 저장 장면
        <select
          value={sceneIndex}
          disabled={disabled || state === "loading"}
          onChange={(event) => {
            setSceneIndex(Number(event.target.value));
            setTimeInput("0");
            setRequest(0);
            setState("idle");
            setImageReady(false);
            setMessage("");
          }}
        >
          {project.scenes.map((_, index) => (
            <option key={index} value={index}>
              장면 {index + 1}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={frameMode}
          disabled={disabled || state === "loading"}
          onChange={(event) => {
            setFrameMode(event.target.checked);
            resetPreview();
          }}
        />
        재생 시점의 프레임 내보내기
      </label>
      {frameMode && (
        <label>
          프레임 시점 (밀리초)
          <input
            type="number"
            min={0}
            max={duration}
            step={1}
            value={timeInput}
            disabled={disabled || state === "loading"}
            onChange={(event) => {
              setTimeInput(event.target.value);
              resetPreview();
            }}
          />
          <span>0부터 {duration}까지 입력하세요. 실험 단계는 장면 시간에 균등하게 배치됩니다.</span>
        </label>
      )}
      <button
        type="button"
        disabled={disabled || state === "loading" || (frameMode && !validTime)}
        onClick={preview}
      >
        {state === "loading" ? "미리보기 불러오는 중…" : "저장본 내보내기 미리보기"}
      </button>
      {state === "ready" && (
        <figure>
          {/* Direct authenticated SVG preserves the server policy and avoids an image optimization cache. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={svgUrl}
            width={1080}
            height={1920}
            alt={`저장된 revision ${project.currentRevisionNumber}, 장면 ${sceneIndex + 1}의 ${frameMode ? `${timeInput}ms 프레임` : "정적"} 내보내기 미리보기`}
            onLoad={() => setImageReady(true)}
            onError={() => {
              setImageReady(false);
              setState("failed");
              setMessage(
                "그림을 표시하지 못했습니다. 로그인 또는 장면의 출력 가능 상태를 확인하세요."
              );
            }}
          />
          <figcaption>
            SVG와 PNG는 이 저장 장면과 선택한 시점을 사용합니다. 글꼴 렌더링은 브라우저마다 조금
            다를 수 있습니다.
          </figcaption>
        </figure>
      )}
      {message && <p role="status">{message}</p>}
      <VisualDownloadButtons
        key={`${svgUrl}:${request}`}
        svgUrl={svgUrl}
        disabled={disabled || !imageReady || state !== "ready"}
      />
      <SavedMotionExport
        key={sceneIndex}
        path={svgUrl.replace(/frame\.svg\?timeMillis=.*$/, "export.svg")}
        disabled={disabled}
      />
      <p>비공개 파일 내보내기는 공개 승인이 아닙니다. 받은 파일의 공유 여부는 직접 결정하세요.</p>
    </section>
  );
}
