"use client";
import { useEffect, useRef, useState } from "react";
import {
  exportMotionFile,
  savedFramePlan,
  downloadMotionFile,
  MediaExportError,
} from "../../../lib/media-export";
import styles from "./visual-explanations.module.css";
import type { MotionFileFormat } from "../../../lib/media-export-contract";
export function SavedMotionExport({ path, disabled }: { path: string; disabled: boolean }) {
  const [format, setFormat] = useState<MotionFileFormat>("gif");
  const [start, setStart] = useState("0"),
    [end, setEnd] = useState("2000");
  const [busy, setBusy] = useState(false),
    [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [message, setMessage] = useState(""),
    [result, setResult] = useState<{ file: Blob; url: string; format: MotionFileFormat } | null>(
      null
    );
  const endEdited = useRef(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    void savedFramePlan(path, AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]))
      .then((plan) => {
        if (!controller.signal.aborted && !endEdited.current)
          setEnd(String(Math.min(12000, plan.durationMillis)));
      })
      .catch(() => {
        /* Explicit start reports any unavailable plan; it never silently substitutes content. */
      });
    return () => controller.abort();
  }, [path]);
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result]
  );
  async function create() {
    if (busy || disabled) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setMessage("");
    setResult(null);
    setProgress({ completed: 0, total: 0 });
    try {
      if (!/^(0|[1-9][0-9]*)$/.test(start) || !/^(0|[1-9][0-9]*)$/.test(end))
        throw new MediaExportError("input");
      const output = await exportMotionFile(
        path,
        format,
        Number(start),
        Number(end),
        controller.signal,
        (completed, total) => {
          if (!controller.signal.aborted) setProgress({ completed, total });
        }
      );
      if (controller.signal.aborted) return;
      setResult({ file: output.file, url: URL.createObjectURL(output.file), format });
      setMessage(
        `${output.settings.width} × ${output.settings.height} · ${output.settings.fps} FPS · ${(output.settings.frameCount / output.settings.fps).toFixed(2)}초 · ${Math.ceil(output.file.size / 1024)} KiB`
      );
    } catch (error) {
      const reason = error instanceof MediaExportError ? error.reason : "codec";
      const messages = {
        input: "저장본에서 250ms~12초 구간을 정수 밀리초로 선택하세요.",
        busy: "다른 영상 작업을 마치거나 취소한 뒤 시작하세요.",
        unsupported:
          "이 브라우저는 MP4 인코더를 지원하지 않습니다. GIF 또는 SVG·PNG로 내려받으세요.",
        session: "로그인 상태를 확인한 뒤 다시 시작하세요. 편집한 내용은 유지됩니다.",
        frame: "저장본 프레임을 읽지 못했습니다. 접근 상태와 장면의 출력 제한을 확인하세요.",
        codec: "영상 생성에 실패했습니다. 다시 시도하거나 GIF·SVG·PNG를 사용하세요.",
        limit: "파일 크기 또는 처리 제한에 도달했습니다. 더 짧은 구간으로 다시 시작하세요.",
        timeout: "90초 처리 제한에 도달했습니다. 더 짧은 구간으로 다시 시작하세요.",
        cancelled: "영상 생성을 취소했습니다.",
      };
      setMessage(messages[reason]);
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <section aria-label="GIF·MP4 영상 내보내기">
      <h3>움직이는 파일</h3>
      <p>
        저장본의 선택 구간을 파일로 만듭니다. 공개 승인과 별개이며 미저장 편집·독자 임시 입력은
        포함하지 않습니다.
      </p>
      <label>
        영상 형식
        <select
          value={format}
          disabled={disabled || busy}
          onChange={(e) => setFormat(e.target.value === "mp4" ? "mp4" : "gif")}
        >
          <option value="gif">GIF · 10 FPS</option>
          <option value="mp4">MP4 · 30 FPS</option>
        </select>
      </label>
      <label>
        시작 시점 (밀리초)
        <input
          type="number"
          min={0}
          step={1}
          value={start}
          disabled={disabled || busy}
          onChange={(e) => setStart(e.target.value)}
        />
      </label>
      <label>
        끝 시점 (밀리초)
        <input
          type="number"
          min={250}
          max={60000}
          step={1}
          value={end}
          disabled={disabled || busy}
          onChange={(e) => {
            endEdited.current = true;
            setEnd(e.target.value);
          }}
        />
      </label>
      <p>
        최대 12초·640px 폭·16MiB입니다. 선택한 시작·끝 상태를 포함해 프레임을 배치하며 파일 길이는
        한 프레임 단위로 올림합니다. 실험 단계의 시간은 실측이 아닙니다.
      </p>
      <button type="button" disabled={disabled || busy} onClick={() => void create()}>
        영상 만들기
      </button>
      {busy && (
        <>
          <button type="button" onClick={() => active.current?.abort()}>
            생성 취소
          </button>
          <progress
            aria-label="영상 생성 진행"
            max={progress.total || 1}
            value={progress.completed}
          />
        </>
      )}
      <p role="status">{message}</p>
      {result && (
        <figure>
          {result.format === "gif" ? (
            // Application-generated GIF bytes only; raw URLs and SVG are never accepted here.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={result.url}
              alt="생성한 GIF 파일 미리보기"
              className={styles.motionExportMedia}
            />
          ) : (
            <video
              src={result.url}
              controls
              preload="metadata"
              aria-label="생성한 MP4 파일 미리보기"
              className={styles.motionExportMedia}
            />
          )}
          <figcaption>
            이 파일을 확인한 뒤 내려받으세요. 파일 공유 여부는 직접 결정하세요.
          </figcaption>
          <button type="button" onClick={() => downloadMotionFile(result.file, result.format)}>
            {result.format.toUpperCase()} 파일 다운로드
          </button>
        </figure>
      )}
    </section>
  );
}
