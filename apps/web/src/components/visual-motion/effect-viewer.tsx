"use client";
import { useRef } from "react";
import styles from "./effect-viewer.module.css";
import { PlaygroundRunner } from "./playground-runner";
import { EffectFrame } from "./effect-frame";
import { effectProgress, type ReviewedEffect, type Camera } from "./effect-types";
export type EffectViewState = { progress?: number; camera?: Camera };
export function defaultCamera(effect: ReviewedEffect, progress: number): Camera {
  const space = effect.space!;
  const mix = (a: number, b: number) => a + (b - a) * progress;
  return {
    yaw: space.mode === "ISOMETRIC" ? 45 : mix(space.from.yaw, space.to.yaw),
    pitch: space.mode === "ISOMETRIC" ? 35.264 : mix(space.from.pitch, space.to.pitch),
    zoom: mix(space.from.zoom, space.to.zoom),
  };
}
export function EffectViewer({
  effect,
  time,
  state,
  onChange,
  interactive,
}: {
  effect: ReviewedEffect;
  time: number;
  state?: EffectViewState;
  onChange: (state: EffectViewState) => void;
  interactive: boolean;
}) {
  const drag = useRef<{ pointerId: number; x: number; y: number; camera: Camera } | undefined>(
    undefined
  );
  const progress = state?.progress ?? effectProgress(effect, time);
  const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
  return (
    <EffectFrame
      className={interactive && effect.space ? styles.drag : undefined}
      effect={effect}
      progress={progress}
      camera={state?.camera}
      onPointerDown={
        interactive && effect.space
          ? (e) => {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = {
                pointerId: e.pointerId,
                x: e.clientX,
                y: e.clientY,
                camera: state?.camera ?? defaultCamera(effect, progress),
              };
            }
          : undefined
      }
      onPointerMove={
        interactive && effect.space
          ? (e) => {
              if (drag.current?.pointerId !== e.pointerId) return;
              e.stopPropagation();
              onChange({
                ...state,
                camera: {
                  ...drag.current.camera,
                  yaw: clamp(
                    drag.current.camera.yaw + (e.clientX - drag.current.x) * 0.3,
                    -180,
                    180
                  ),
                  pitch: clamp(
                    drag.current.camera.pitch + (e.clientY - drag.current.y) * 0.3,
                    -80,
                    80
                  ),
                },
              });
            }
          : undefined
      }
      onPointerUp={
        interactive && effect.space
          ? (e) => {
              if (drag.current?.pointerId === e.pointerId) {
                e.stopPropagation();
                drag.current = undefined;
              }
            }
          : undefined
      }
    />
  );
}
export function EffectControls({
  effects,
  time,
  states,
  onChange,
  interactive,
}: {
  effects: ReviewedEffect[];
  time: number;
  states: Record<number, EffectViewState>;
  onChange: (index: number, state: EffectViewState) => void;
  interactive: boolean;
}) {
  return (
    <div className={styles.controls}>
      {effects.map((effect, index) => {
        const state = states[index] ?? {},
          progress = state.progress ?? effectProgress(effect, time),
          camera = effect.space ? (state.camera ?? defaultCamera(effect, progress)) : undefined;
        return (
          <section key={index} aria-label={effect.title + " 조작"}>
            {effect.playground && (
              <PlaygroundRunner
                source={effect.playground.source}
                title={effect.title}
                interactive={interactive}
              />
            )}
            {interactive && effect.compare && (
              <label>
                변경 전후 비교
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(progress * 100)}
                  onChange={(e) =>
                    onChange(index, { ...state, progress: Number(e.target.value) / 100 })
                  }
                />
              </label>
            )}
            {interactive && camera && (
              <details>
                <summary>{effect.title} 시점</summary>
                <p>그림을 마우스나 터치로 드래그해 회전할 수 있습니다.</p>
                {(["yaw", "pitch", "zoom"] as const).map((key) => (
                  <label key={key}>
                    {{ yaw: "수평 회전", pitch: "수직 회전", zoom: "확대" }[key]}
                    <input
                      type="range"
                      min={key === "yaw" ? -180 : key === "pitch" ? -80 : 0.5}
                      max={key === "yaw" ? 180 : key === "pitch" ? 80 : 2}
                      step={key === "zoom" ? 0.05 : 1}
                      value={camera[key]}
                      onChange={(e) =>
                        onChange(index, {
                          ...state,
                          camera: { ...camera, [key]: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                ))}
                <button
                  type="button"
                  onClick={() => onChange(index, { ...state, camera: undefined })}
                  aria-label="기본 시점"
                >
                  ↺
                </button>
              </details>
            )}
            {!effect.playground && (
              <details>
                <summary>{effect.title} 데이터</summary>
                {effect.lines ? (
                  <pre>{effect.lines.text.join("\n")}</pre>
                ) : (
                  <pre>
                    {JSON.stringify(
                      {
                        ...(effect.path ? { points: effect.path.points } : {}),
                        ...(effect.morph ? { shapes: effect.morph } : {}),
                        ...(effect.particles ? { particles: effect.particles.items } : {}),
                        ...(effect.typography ? { text: effect.typography.items } : {}),
                        ...(effect.compare
                          ? { before: effect.compare.before, after: effect.compare.after }
                          : {}),
                        ...(effect.space
                          ? { objects: effect.space.objects, camera: effect.space.from }
                          : {}),
                        keyframes: effect.keyframes,
                      },
                      null,
                      2
                    )}
                  </pre>
                )}
              </details>
            )}
          </section>
        );
      })}
    </div>
  );
}
