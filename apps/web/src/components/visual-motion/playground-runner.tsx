"use client";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import {
  playgroundLimits,
  validPlaygroundSource,
  type PlaygroundResult,
} from "./playground-contract";
import { startPlayground, type PlaygroundRun } from "./playground-coordinator";
import styles from "./playground-runner.module.css";
const subscribe = () => () => {};
export function PlaygroundRunner({
  source,
  title,
  interactive,
  editable = true,
  showSource = true,
}: {
  source: string;
  title: string;
  interactive: boolean;
  editable?: boolean;
  showSource?: boolean;
}) {
  const inputId = useId();
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  const [draft, setDraft] = useState({ base: source, text: source });
  const code = draft.base === source ? draft.text : source;
  const [pending, setPending] = useState<string | undefined>();
  const [result, setResult] = useState<{ source: string; value: PlaygroundResult } | undefined>();
  const run = useRef<PlaygroundRun | undefined>(undefined),
    generation = useRef(0);
  const active = hydrated && interactive,
    running = pending === code;
  const invalidate = useCallback(() => {
    generation.current++;
    run.current?.cancel();
    run.current = undefined;
  }, []);
  function discardResult() {
    invalidate();
    setPending(undefined);
    setResult(undefined);
  }
  useEffect(() => {
    const stop = () => {
      if (document.hidden) run.current?.cancel();
    };
    document.addEventListener("visibilitychange", stop);
    return () => {
      document.removeEventListener("visibilitychange", stop);
      invalidate();
    };
  }, [source, invalidate]);
  function execute() {
    const version = ++generation.current;
    run.current?.cancel();
    const request = startPlayground(code);
    run.current = request;
    setPending(code);
    setResult(undefined);
    void request.result.then((value) => {
      if (generation.current !== version) return;
      setResult({ source: code, value });
      setPending(undefined);
      run.current = undefined;
    });
  }
  const current = result?.source === code ? result.value : undefined;
  return (
    <section className={styles.runner} aria-label={title + " 코드 실험"}>
      {showSource &&
        (active && editable ? (
          <>
            <label htmlFor={inputId}>JavaScript 코드</label>
            <textarea
              id={inputId}
              value={code}
              maxLength={playgroundLimits.sourceCharacters}
              spellCheck={false}
              onChange={(e) => {
                discardResult();
                setDraft({ base: source, text: e.target.value });
              }}
            />
          </>
        ) : (
          <pre className={styles.source}>{source}</pre>
        ))}
      {active && (
        <div className={styles.actions}>
          <button
            type="button"
            disabled={running || !validPlaygroundSource(code)}
            onClick={execute}
          >
            실행
          </button>
          <button type="button" disabled={!running} onClick={() => run.current?.cancel()}>
            중지
          </button>
          {editable && (
            <button
              type="button"
              onClick={() => {
                discardResult();
                setDraft({ base: source, text: source });
              }}
            >
              기본 코드
            </button>
          )}
          <small>JavaScript 계산 예제 · DOM·네트워크·Node.js API 없음</small>
        </div>
      )}
      {active && <p className={styles.limits}>최대 4096자 · 실행 1초 · 출력 20개</p>}
      <p role="status" aria-live="polite">
        {running
          ? "실행 중…"
          : current
            ? {
                COMPLETED: "실행 완료",
                EXECUTION_ERROR: "실행 오류",
                TIME_LIMIT: "실행 제한",
                OUTPUT_LIMIT: "출력 제한",
                BOOTSTRAP_ERROR: "준비 실패",
                INVALID_INPUT: "입력 확인",
                BUSY: "다른 코드 실행 중",
                CANCELLED: "중지함",
              }[current.status]
            : active
              ? "실행 버튼을 누르면 결과가 여기에 표시됩니다."
              : "전체 예제 코드를 읽을 수 있습니다."}
      </p>
      {current?.error && <p role="alert">{current.error}</p>}
      {current && (
        <pre aria-label="실행 결과" className={styles.output}>
          {current.output.length ? current.output.join("\n") : "출력 없음"}
        </pre>
      )}
    </section>
  );
}
