"use client";

import styles from "./visuals.module.css";
import { useState } from "react";
import {
  downloadVisual,
  VisualDownloadError,
  type VisualFileFormat,
} from "../../lib/visual-download";

export function VisualDownloadButtons({
  svgUrl,
  disabled = false,
  compact = false,
}: {
  svgUrl: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function download(format: VisualFileFormat) {
    if (disabled || pending) return;
    setPending(true);
    setMessage("");
    try {
      await downloadVisual(svgUrl, format);
      setMessage("브라우저에 다운로드를 요청했습니다. 저장 여부는 다운로드 목록에서 확인하세요.");
    } catch (error) {
      setMessage(
        error instanceof VisualDownloadError && error.reason === "session"
          ? "로그인 상태를 확인한 뒤 다시 내려받으세요."
          : format === "png"
            ? "PNG를 만들지 못했습니다. 장면의 접근 상태를 확인하거나 SVG로 내려받으세요."
            : "SVG를 내려받지 못했습니다. 공개 취소 또는 접근 상태를 확인한 뒤 다시 시도하세요."
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <details className={styles.downloadMenu} open={compact ? undefined : true}>
      <summary>↓ 다운로드</summary>
      <div role="group" aria-label="그림 파일 다운로드" aria-busy={pending}>
        <button type="button" disabled={disabled || pending} onClick={() => void download("svg")}>
          SVG 다운로드
        </button>{" "}
        <button type="button" disabled={disabled || pending} onClick={() => void download("png")}>
          PNG 다운로드
        </button>
        <p role="status">{message}</p>
        <noscript>
          <a href={svgUrl} download="visual-scene.svg" rel="noreferrer">
            SVG 파일 내려받기
          </a>
        </noscript>
      </div>
    </details>
  );
}
