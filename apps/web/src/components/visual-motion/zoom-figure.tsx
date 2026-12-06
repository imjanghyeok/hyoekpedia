"use client";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type PointerEvent,
} from "react";
import styles from "./zoom-figure.module.css";
const subscribe = () => () => {};
export function clampPan(value: number, dimension: number, scale: number) {
  const extent = Math.max(0, (dimension * (scale - 1)) / 2);
  return Math.max(-extent, Math.min(extent, value));
}
export function ZoomFigure({ children }: { children: ReactNode }) {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; x: number; y: number; panX: number; panY: number } | null>(
    null
  );
  useEffect(() => {
    const target = viewport.current;
    if (!target || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const bounds = target.getBoundingClientRect();
      setPan((current) => ({
        x: clampPan(current.x, bounds.width, scale),
        y: clampPan(current.y, bounds.height, scale),
      }));
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [scale]);
  function move(x: number, y: number, zoom = scale) {
    const bounds = viewport.current?.getBoundingClientRect();
    if (!bounds) return;
    setPan({ x: clampPan(x, bounds.width, zoom), y: clampPan(y, bounds.height, zoom) });
  }
  function zoom(next: number) {
    setScale(next);
    move(pan.x, pan.y, next);
    drag.current = null;
  }
  function start(event: PointerEvent<HTMLDivElement>) {
    if (scale === 1 || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  }
  return (
    <div className={styles.figure}>
      <div
        ref={viewport}
        className={styles.viewport}
        style={{ touchAction: scale > 1 ? "none" : "auto", cursor: scale > 1 ? "grab" : undefined }}
        role="group"
        aria-label="그림 이동 영역"
        tabIndex={scale > 1 ? 0 : undefined}
        onPointerDown={start}
        onPointerMove={(event) => {
          const origin = drag.current;
          if (origin?.pointer === event.pointerId)
            move(origin.panX + event.clientX - origin.x, origin.panY + event.clientY - origin.y);
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onKeyDown={(event) => {
          if (scale === 1) return;
          const delta = event.shiftKey ? 80 : 20;
          const directions: Record<string, [number, number]> = {
            ArrowLeft: [delta, 0],
            ArrowRight: [-delta, 0],
            ArrowUp: [0, delta],
            ArrowDown: [0, -delta],
          };
          const direction = directions[event.key];
          if (direction) {
            event.preventDefault();
            move(pan.x + direction[0], pan.y + direction[1]);
          } else if (event.key === "Escape") {
            setScale(1);
            setPan({ x: 0, y: 0 });
          }
        }}
      >
        <div
          className={styles.content}
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})` }}
        >
          {children}
        </div>
      </div>
      {hydrated && (
        <div className={styles.tools} aria-label="그림 확대">
          <button
            type="button"
            aria-label="그림 축소"
            disabled={scale <= 1}
            onClick={() => zoom(Math.max(1, scale - 0.5))}
          >
            −
          </button>
          <output aria-live="polite">{Math.round(scale * 100)}%</output>
          <button
            type="button"
            aria-label="그림 확대"
            disabled={scale >= 3}
            onClick={() => zoom(Math.min(3, scale + 0.5))}
          >
            +
          </button>
          {scale > 1 && (
            <button
              type="button"
              onClick={() => {
                setScale(1);
                setPan({ x: 0, y: 0 });
              }}
            >
              맞춰 보기
            </button>
          )}
        </div>
      )}
      {scale > 1 && (
        <p className={styles.hint}>
          그림을 끌어 이동하세요. 키보드는 그림에 초점을 두고 방향키, Esc로 원래 크기.
        </p>
      )}
    </div>
  );
}
