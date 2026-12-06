"use client";
import { useEffect, useRef, useState } from "react";
import {
  simulationDraft,
  parseSimulationDraft,
  SimulationInputFields,
  type SimulationDraft,
} from "./simulation-input";
import type { ReviewedSimulation, SimulationTrace } from "./simulation-types";
import styles from "./simulation-explorer.module.css";
export type SimulationSelection = Record<number, { trace: SimulationTrace; step: number }>;
export function SimulationExplorer({
  items,
  runBase,
  interactive,
  onChange,
}: {
  items: ReviewedSimulation[];
  runBase?: string;
  interactive: boolean;
  onChange: (index: number, trace: SimulationTrace, step: number) => void;
}) {
  return (
    <div className={styles.experiments}>
      {items.map((item, index) => (
        <Experiment
          key={index}
          item={item}
          runUrl={runBase ? runBase + "/" + index + "/run" : undefined}
          interactive={interactive}
          onChange={(trace, step) => onChange(index, trace, step)}
        />
      ))}
    </div>
  );
}
function Experiment({
  item,
  runUrl,
  interactive,
  onChange,
}: {
  item: ReviewedSimulation;
  runUrl?: string;
  interactive: boolean;
  onChange: (trace: SimulationTrace, step: number) => void;
}) {
  const [trace, setTrace] = useState(item.trace),
    [step, setStep] = useState(item.trace.frames.length - 1),
    [playing, setPlaying] = useState(false),
    [draft, setDraft] = useState<SimulationDraft>(() => simulationDraft(item.trace.input)),
    [pending, setPending] = useState(false),
    [error, setError] = useState<string>(),
    [reduced, setReduced] = useState(true);
  const request = useRef<AbortController | null>(null),
    generation = useRef(0);
  const callback = useRef(onChange);
  useEffect(() => {
    callback.current = onChange;
  }, [onChange]);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setReduced(preference.matches);
      if (preference.matches) setPlaying(false);
    };
    const stop = () => setPlaying(false);
    update();
    preference.addEventListener("change", update);
    document.addEventListener("visibilitychange", stop);
    window.addEventListener("blur", stop);
    return () => {
      preference.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", stop);
      window.removeEventListener("blur", stop);
      request.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!playing || reduced) return;
    const timer = setTimeout(() => {
      const next = Math.min(trace.frames.length - 1, step + 1);
      setStep(next);
      callback.current(trace, next);
      if (next === trace.frames.length - 1) setPlaying(false);
    }, 700);
    return () => clearTimeout(timer);
  }, [playing, reduced, trace, step]);
  function seek(next: number) {
    setPlaying(false);
    setStep(next);
    onChange(trace, next);
  }
  async function run() {
    const input = parseSimulationDraft(trace.kind, draft);
    if (!input || !runUrl) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const current = ++generation.current;
    setPending(true);
    setError(undefined);
    setPlaying(false);
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(runUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        credentials: "omit",
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok)
        throw new Error(
          response.status === 404
            ? "공개가 철회되었거나 사용할 수 없는 그림입니다."
            : response.status === 429
              ? "계산 요청이 많습니다. 잠시 뒤 다시 실행하세요."
              : "입력이나 지원 모형을 확인하세요."
        );
      const next = (await response.json()) as SimulationTrace;
      if (!controller.signal.aborted && current === generation.current) {
        setTrace(next);
        setStep(0);
        onChange(next, 0);
      }
    } catch (error) {
      if (current === generation.current)
        setError(
          controller.signal.aborted
            ? "계산을 완료하지 못했습니다. 입력은 유지됩니다."
            : error instanceof Error
              ? error.message
              : "계산하지 못했습니다."
        );
    } finally {
      clearTimeout(timeout);
      if (current === generation.current) setPending(false);
    }
  }
  const frame = trace.frames[step];
  return (
    <section className={styles.experiment} aria-label={item.title + " 실험"}>
      <div className={styles.controls}>
        <strong>{item.title}</strong>
        {interactive && (
          <>
            <button
              type="button"
              aria-label="이전 단계"
              disabled={step === 0}
              onClick={() => seek(step - 1)}
            >
              ‹
            </button>
            <button
              type="button"
              aria-label={playing ? "알고리즘 일시정지" : "알고리즘 재생"}
              disabled={reduced || trace.frames.length < 2}
              onClick={() => {
                if (step === trace.frames.length - 1) {
                  setStep(0);
                  onChange(trace, 0);
                }
                setPlaying((value) => !value);
              }}
            >
              {playing ? "Ⅱ" : "▶"}
            </button>
            <button
              type="button"
              aria-label="다음 단계"
              disabled={step === trace.frames.length - 1}
              onClick={() => seek(step + 1)}
            >
              ›
            </button>
            <label>
              <span className={styles.srOnly}>알고리즘 단계</span>
              <input
                type="range"
                min={0}
                max={trace.frames.length - 1}
                value={step}
                onChange={(event) => seek(Number(event.target.value))}
              />
            </label>
          </>
        )}
        <output>
          {step + 1} / {trace.frames.length}
        </output>
      </div>
      <p aria-live="polite">
        {frame.action} · {frame.explanation}
      </p>
      {interactive && runUrl && (
        <details>
          <summary>입력 바꿔 실험하기</summary>
          <SimulationInputFields
            kind={trace.kind}
            draft={draft}
            disabled={pending}
            onChange={(value) => {
              setDraft(value);
              generation.current++;
              request.current?.abort();
              setPending(false);
            }}
          />
          <button
            type="button"
            disabled={pending || !parseSimulationDraft(trace.kind, draft)}
            onClick={() => void run()}
          >
            {pending ? "계산 중…" : "새 입력 계산"}
          </button>
          {error && <p role="alert">{error}</p>}
          <p>이 실험은 글과 승인한 원본을 수정하지 않습니다.</p>
        </details>
      )}
      <details>
        <summary>모형·입력·계산 과정</summary>
        <p>{trace.assumptions}</p>
        {item.conditions && <p>{item.conditions}</p>}
        <pre>{JSON.stringify(trace.input, null, 2)}</pre>
        <ol>
          {trace.pseudocode.map((line, index) => (
            <li key={index} className={index === frame.codeLine ? styles.active : undefined}>
              {line}
            </li>
          ))}
        </ol>
        <ol>
          {trace.frames.map((frame, index) => (
            <li key={index}>
              {frame.action} · {frame.explanation}
            </li>
          ))}
        </ol>
        <pre>{JSON.stringify(trace.outcome, null, 2)}</pre>
      </details>
    </section>
  );
}
