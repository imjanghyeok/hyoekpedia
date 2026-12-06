"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { VisualSceneContent } from "./visual-scene-content";
import type { VisualSceneView } from "./visual-types";
import { storyPosition } from "./story-position";
import styles from "./scroll-story.module.css";
const media = "(min-width: 1100px) and (prefers-reduced-motion: no-preference)";
function subscribe(listener: () => void) {
  const q = window.matchMedia(media);
  q.addEventListener("change", listener);
  return () => q.removeEventListener("change", listener);
}
export function ScrollStory({
  scenes,
  fallback,
  inline,
  visualSlug,
}: {
  scenes: VisualSceneView[];
  fallback: ReactNode;
  inline: boolean;
  visualSlug?: string;
}) {
  const desktop = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(media).matches && CSS.supports("overflow-x", "clip"),
    () => false
  );
  const [linear, setLinear] = useState(false),
    [large, setLarge] = useState(false);
  const root = useRef<HTMLDivElement>(null),
    parts = useRef<(HTMLElement | null)[]>([]);
  const [view, setView] = useState({ index: 0, progress: 0 });
  const active = desktop && large && !linear;
  useEffect(() => {
    const element = root.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const resize = new ResizeObserver(() => setLarge(element.clientWidth >= 800));
    resize.observe(element);
    return () => resize.disconnect();
  }, []);
  useEffect(() => {
    if (!active) return;
    let frame: number | undefined;
    const update = () => {
      frame = undefined;
      if (document.hidden) return;
      const center = window.innerHeight * 0.5;
      const next = storyPosition(
        parts.current.map(
          (part) => part?.getBoundingClientRect() ?? { top: Infinity, bottom: Infinity, height: 1 }
        ),
        center,
        {
          minimum: center - window.scrollY,
          maximum:
            center +
            Math.max(0, document.documentElement.scrollHeight - window.innerHeight) -
            window.scrollY,
        }
      );
      setView((old) => (old.index === next.index && old.progress === next.progress ? old : next));
    };
    const schedule = () => {
      if (frame === undefined) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [active, scenes]);
  return (
    <div ref={root} className={styles.root}>
      {desktop && large && (
        <button className={styles.toggle} type="button" onClick={() => setLinear((v) => !v)}>
          {linear ? "스크롤 설명으로 보기" : "전체 그림 보기"}
        </button>
      )}
      {active ? (
        <section className={styles.story} aria-label="스크롤 설명" data-active-stage={view.index}>
          <div className={styles.narrative}>
            {scenes.map((scene, index) => (
              <section
                key={scene.position}
                ref={(el) => {
                  parts.current[index] = el;
                }}
                className={styles.part}
                aria-label={scene.caption}
                data-story-step={index}
              >
                <h3>{scene.caption}</h3>
                <p>{scene.transcript}</p>
              </section>
            ))}
          </div>
          <div className={styles.sticky}>
            <p className={styles.current} aria-live="polite">
              {scenes[view.index].caption}
            </p>
            <VisualSceneContent
              key={scenes[view.index].imageUrl}
              scene={scenes[view.index]}
              inline={inline}
              visualSlug={visualSlug}
              scrollProgress={view.progress}
            />
          </div>
        </section>
      ) : (
        fallback
      )}
    </div>
  );
}
