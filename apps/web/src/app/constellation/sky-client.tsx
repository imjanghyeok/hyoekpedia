"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { GraphScene } from "./graph-types";
import { createSkyRenderer, type Camera } from "./sky-renderer";
import styles from "./constellation.module.css";

export function SkyClient({ scene, children }: { scene: GraphScene; children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    fallback = useRef<HTMLDivElement>(null);
  const commands = useRef<{
    redraw: () => void;
    focus: (index: number) => void;
    stopAnimation: () => void;
  } | null>(null);
  const camera = useRef<Camera>({ yaw: 0.65, pitch: -0.25, zoom: 1 });
  const selectedIndex = useRef(0);
  const articleList = useRef<HTMLDetailsElement>(null);
  const [interactive, setInteractive] = useState(false);
  const [selected, setSelected] = useState(0),
    [zoom, setZoom] = useState(1);
  const node = scene.nodes[selected];
  const related = [
    ...new Set(
      scene.edges.flatMap((edge) =>
        edge.a === selected ? [edge.b] : edge.b === selected ? [edge.a] : []
      )
    ),
  ];

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const renderer = createSkyRenderer(element, scene);
    if (!renderer) return;
    let frame: number | null = null,
      animation: number | null = null,
      hover = -1,
      disposed = false,
      ready = false;
    let drag: {
      id: number;
      x: number;
      y: number;
      yaw: number;
      pitch: number;
      moved: boolean;
    } | null = null;
    const draw = () => {
      renderer.draw(camera.current, selectedIndex.current);
      element.dataset.ready = "true";
      if (!ready) {
        ready = true;
        setInteractive(true);
      }
      if (fallback.current) fallback.current.hidden = true;
    };
    const flush = () => {
      if (frame !== null) {
        cancelAnimationFrame(frame);
        frame = null;
      }
      draw();
    };
    const redraw = () => {
      if (frame === null)
        frame = requestAnimationFrame(() => {
          frame = null;
          draw();
        });
    };
    const stopAnimation = () => {
      if (animation !== null) cancelAnimationFrame(animation);
      animation = null;
    };
    const focus = (index: number) => {
      stopAnimation();
      hover = -1;
      if (!scene.positions[index]) return;
      // Selection changes emphasis only; the universe positions stay fixed.
      redraw();
    };
    commands.current = { redraw, focus, stopAnimation };
    const pick = (event: PointerEvent) => {
      const box = element.getBoundingClientRect();
      return renderer.pick(event.clientX - box.x, event.clientY - box.y);
    };
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || drag) return;
      stopAnimation();
      element.setPointerCapture(event.pointerId);
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        yaw: camera.current.yaw,
        pitch: camera.current.pitch,
        moved: false,
      };
    };
    const move = (event: PointerEvent) => {
      if (drag) {
        if (event.pointerId !== drag.id) return;
        const dx = event.clientX - drag.x,
          dy = event.clientY - drag.y;
        drag.moved ||= Math.hypot(dx, dy) > 4;
        camera.current.yaw = drag.yaw + dx * 0.007;
        camera.current.pitch = Math.max(-1.3, Math.min(1.3, drag.pitch + dy * 0.007));
        hover = -1;
        redraw();
      } else {
        const next = pick(event);
        if (next !== hover) {
          hover = next;
          redraw();
        }
      }
    };
    const up = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return;
      const moved = drag.moved;
      drag = null;
      flush();
      if (!moved) {
        const i = pick(event);
        if (i >= 0) {
          selectedIndex.current = i;
          setSelected(i);
          focus(i);
        }
      }
    };
    const cancel = () => {
      drag = null;
    };
    const leave = () => {
      if (!drag && hover !== -1) {
        hover = -1;
        redraw();
      }
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      stopAnimation();
      camera.current.zoom = Math.max(0.6, Math.min(4, camera.current.zoom - event.deltaY * 0.001));
      setZoom(camera.current.zoom);
      redraw();
    };
    const key = (event: KeyboardEvent) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-"].includes(event.key))
        return;
      event.preventDefault();
      stopAnimation();
      if (event.key === "ArrowLeft") camera.current.yaw -= 0.12;
      if (event.key === "ArrowRight") camera.current.yaw += 0.12;
      if (event.key === "ArrowUp")
        camera.current.pitch = Math.max(-1.3, camera.current.pitch - 0.12);
      if (event.key === "ArrowDown")
        camera.current.pitch = Math.min(1.3, camera.current.pitch + 0.12);
      if (["+", "=", "-"].includes(event.key)) {
        camera.current.zoom = Math.max(
          0.6,
          Math.min(4, camera.current.zoom + (event.key === "-" ? -0.2 : 0.2))
        );
        setZoom(camera.current.zoom);
      }
      redraw();
    };
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", cancel);
    element.addEventListener("pointerleave", leave);
    element.addEventListener("wheel", wheel, { passive: false });
    element.addEventListener("keydown", key);
    const resize = () => {
      renderer.resize();
      redraw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    const fonts = () => {
      if (!disposed) resize();
    };
    document.fonts.ready.then(fonts);
    document.fonts.addEventListener("loadingdone", fonts);
    return () => {
      disposed = true;
      observer.disconnect();
      stopAnimation();
      if (frame !== null) cancelAnimationFrame(frame);
      commands.current = null;
      document.fonts.removeEventListener("loadingdone", fonts);
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", cancel);
      element.removeEventListener("pointerleave", leave);
      element.removeEventListener("wheel", wheel);
      element.removeEventListener("keydown", key);
    };
  }, [scene]);

  const choose = (index: number) => {
    selectedIndex.current = index;
    setSelected(index);
    commands.current?.focus(index);
    if (articleList.current) articleList.current.open = false;
    canvas.current?.focus({ preventScroll: true });
  };
  const renderRelated = (index: number) => (
    <li key={scene.nodes[index].slug}>
      <a href={`/knowledge/${scene.nodes[index].slug}`}>{scene.nodes[index].title}</a>
      {interactive && (
        <button
          type="button"
          aria-label={`관측: ${scene.nodes[index].title}`}
          onClick={() => choose(index)}
        >
          ↗
        </button>
      )}
    </li>
  );
  return (
    <div className={styles.observation}>
      <div className={styles.space}>
        <div ref={fallback} className={styles.static}>
          {children}
        </div>
        <canvas
          ref={canvas}
          className={styles.canvas}
          data-ready="false"
          data-zoom={zoom.toFixed(2)}
          tabIndex={0}
          role="img"
          aria-label="입체 지식의 우주. 드래그 또는 방향키로 회전, 휠 또는 더하기·빼기 키로 확대, 아래 글 목록에서 관측 대상을 선택하세요."
        />
      </div>
      <p className={styles.hint}>별 · 글 / 연결선 · 관련 지식</p>
      {node && (
        <h2 className={styles.selected} aria-live="polite">
          <a href={`/knowledge/${node.slug}`}>{node.title}</a>
        </h2>
      )}
      {node && (
        <div className={styles.related} aria-label="선택한 글의 연결">
          {related.length ? (
            <details key={node.slug} className={styles.relatedMore} data-sky-related>
              <summary>이어진 글 · {related.length}</summary>
              <ul>{related.map(renderRelated)}</ul>
            </details>
          ) : (
            <p>
              {scene.totalPages > 1
                ? "현재 화면에 표시된 글 중에는 등록된 연결이 없습니다."
                : "아직 공개된 연결이 없는 글입니다."}
            </p>
          )}
        </div>
      )}
      <details ref={articleList} data-sky-links className={styles.articleList}>
        <summary>별자리의 글 목록</summary>
        <ul>
          {scene.nodes.map((item, index) => (
            <li key={item.slug}>
              <a href={`/knowledge/${item.slug}`}>{item.title}</a>
              {interactive && (
                <button
                  type="button"
                  aria-label={`관측: ${item.title}`}
                  aria-pressed={index === selected}
                  onClick={() => choose(index)}
                >
                  관측
                </button>
              )}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
