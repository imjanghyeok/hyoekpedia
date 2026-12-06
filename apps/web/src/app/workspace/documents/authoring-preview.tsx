"use client";

import { useEffect, useRef, useState } from "react";
import type { OwnerSession } from "../session-state";
import styles from "./authoring.module.css";

type PreviewResult = { source: string; html?: string; policy?: string; error?: string };

export function AuthoringPreview({
  markdown,
  session,
  sessionExpired,
  onSessionExpired,
  korean = false,
}: {
  markdown: string;
  session: OwnerSession;
  sessionExpired: boolean;
  onSessionExpired: (expired: boolean) => void;
  korean?: boolean;
}) {
  const [enabled, setEnabled] = useState(true);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<PreviewResult>();
  const sequence = useRef(0);

  useEffect(() => {
    const requestSequence = ++sequence.current;
    if (!enabled || sessionExpired) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/workspace/markdown-preview", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            [session.csrfHeaderName]: session.csrfToken,
          },
          body: JSON.stringify({ contentMarkdown: markdown }),
        });
        if (controller.signal.aborted || requestSequence !== sequence.current) return;
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) onSessionExpired(true);
          throw new Error(
            "Preview unavailable. Your draft has not been saved or changed. Check your session or retry."
          );
        }
        const data: unknown = await response.json();
        if (controller.signal.aborted || requestSequence !== sequence.current) return;
        if (
          !data ||
          typeof data !== "object" ||
          !("renderedHtml" in data) ||
          typeof data.renderedHtml !== "string" ||
          !("renderingPolicyVersion" in data) ||
          typeof data.renderingPolicyVersion !== "string"
        ) {
          throw new Error("The preview response was invalid. Your draft is unchanged.");
        }
        setResult({
          source: markdown,
          html: data.renderedHtml,
          policy: data.renderingPolicyVersion,
        });
      } catch (error) {
        if (controller.signal.aborted || requestSequence !== sequence.current) return;
        setResult({
          source: markdown,
          error:
            error instanceof Error && error.message.startsWith("Preview")
              ? error.message
              : "Could not render the preview. Your draft is unchanged. Retry when the connection returns.",
        });
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [markdown, session, sessionExpired, enabled, retry, onSessionExpired]);

  const current = result?.source === markdown ? result : undefined;
  return (
    <section className={styles.preview} aria-label={korean ? "작성 미리보기" : "Authoring preview"}>
      <h2>{korean ? "작성 미리보기" : "Authoring preview"}</h2>
      <p>
        {korean
          ? "아직 저장하지 않은 본문을 확인합니다. 미리보기만으로 저장되거나 발행되지 않습니다."
          : "This previews unsaved Markdown only. It does not save a revision, approve review, or publish."}
      </p>
      <button type="button" aria-pressed={enabled} onClick={() => setEnabled((value) => !value)}>
        {korean
          ? enabled
            ? "실시간 미리보기 멈추기"
            : "실시간 미리보기 켜기"
          : enabled
            ? "Pause live preview"
            : "Resume live preview"}
      </button>
      {enabled && (
        <>
          {sessionExpired ? (
            <p role="status">
              {korean
                ? "미리보기를 멈췄습니다. 다시 로그인해 주세요. 원고는 이 화면에 남아 있습니다."
                : "Preview paused. Sign in again and check the session; your draft remains here."}
            </p>
          ) : !current ? (
            <p role="status">{korean ? "미리보기를 갱신하고 있습니다…" : "Updating preview…"}</p>
          ) : current.error ? (
            <div>
              <p role="alert">
                {korean
                  ? "미리보기를 불러오지 못했습니다. 원고는 그대로입니다. 로그인과 연결 상태를 확인한 뒤 다시 시도하세요."
                  : current.error}
              </p>
              <button type="button" onClick={() => setRetry((value) => value + 1)}>
                {korean ? "미리보기 다시 시도" : "Retry authoring preview"}
              </button>
            </div>
          ) : (
            <>
              <p className={styles.policy}>
                {korean ? "렌더링 정책" : "Renderer"}: {current.policy}
              </p>
              <div
                className={styles.body}
                aria-label="Unsaved Markdown rendering"
                dangerouslySetInnerHTML={{ __html: current.html ?? "" }}
              />
            </>
          )}
        </>
      )}
    </section>
  );
}
