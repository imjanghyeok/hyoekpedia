"use client";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import styles from "./step-sequence.module.css";

/** The reviewed images remain the source; stage controls never request private authoring data. */
const subscribe = () => () => {};
export function StepSequence({
  children,
  captions,
  listClassName,
}: {
  children: ReactNode[];
  captions: string[];
  listClassName?: string;
}) {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  const [selected, setSelected] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(true);
  const count = children.length;
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setReduced(preference.matches);
      if (preference.matches) setPlaying(false);
    };
    const stop = () => setPlaying(false);
    update();
    preference.addEventListener("change", update);
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      preference.removeEventListener("change", update);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", stop);
    };
  }, []);
  useEffect(() => {
    if (!playing || reduced || selected === null) return;
    // Stage reading time is an application constant, independent of each scene's motion timeline.
    const timer = window.setTimeout(() => {
      if (selected >= count - 1) setPlaying(false);
      else setSelected(selected + 1);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [playing, reduced, selected, count]);
  function select(index: number) {
    setPlaying(false);
    setSelected(index);
  }
  return (
    <section className={styles.sequence} aria-label="단계별 그림">
      {count > 1 && hydrated && (
        <div className={styles.toolbar} aria-label="단계 탐색">
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setSelected(selected === null ? 0 : null);
            }}
          >
            {selected === null ? "한 단계씩 보기" : "전체 보기"}
          </button>
          {selected !== null && (
            <>
              <button
                type="button"
                aria-label="이전 단계"
                disabled={selected === 0}
                onClick={() => select(selected - 1)}
              >
                ←
              </button>
              <output aria-live="polite">
                {selected + 1} / {count}
              </output>
              <button
                type="button"
                aria-label="다음 단계"
                disabled={selected === count - 1}
                onClick={() => select(selected + 1)}
              >
                →
              </button>
              <button
                type="button"
                disabled={reduced}
                aria-label={playing ? "단계 일시정지" : "단계 자동 넘김"}
                title={reduced ? "모션 감소 설정: 이전·다음으로 이동하세요" : "4초마다 다음 단계"}
                onClick={() => {
                  if (!playing && selected === count - 1) setSelected(0);
                  setPlaying((value) => !value);
                }}
              >
                {playing ? "Ⅱ" : "▶"}
              </button>
            </>
          )}
        </div>
      )}
      <ol className={listClassName}>
        {children.map((child, index) => (
          <li
            key={index}
            hidden={selected !== null && selected !== index}
            aria-label={captions[index]}
          >
            {selected === null || selected === index ? child : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
