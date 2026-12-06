"use client";
import { useRef } from "react";
import { EffectFrame } from "../../../components/visual-motion/effect-frame";
import {
  effectProgress,
  type VisualEffect,
  type Point,
} from "../../../components/visual-motion/effect-types";
export function EffectLayer({
  effect,
  selected,
  duration,
  disabled,
  drawPath,
  onChange,
  onSelect,
  onGestureStart,
  onGestureEnd,
}: {
  effect: VisualEffect;
  selected: boolean;
  duration: number;
  disabled: boolean;
  drawPath: boolean;
  onChange: (effect: VisualEffect) => void;
  onSelect: () => void;
  onGestureStart: () => void;
  onGestureEnd: () => void;
}) {
  const drag = useRef<{ index: number; pointerId: number } | undefined>(undefined);
  const editable = selected && !disabled && !effect.locked;
  if (effect.hidden) return null;
  const point = (event: React.PointerEvent<SVGElement>): Point | null => {
    const svg = event.currentTarget.ownerSVGElement,
      matrix = svg?.getScreenCTM();
    if (!matrix) return null;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return {
      x: Math.max(0, Math.min(1, (p.x - effect.x - 24) / (effect.width - 48))),
      y: Math.max(0, Math.min(1, (p.y - effect.y - 96) / (effect.height - 112))),
    };
  };
  const move = (index: number, p: Point) =>
    onChange({
      ...effect,
      path: {
        ...effect.path!,
        points: effect.path!.points.map((old, i) => (i === index ? p : old)),
      },
    });
  return (
    <g>
      <g
        role="button"
        tabIndex={0}
        aria-label={"그래픽 효과: " + effect.title}
        onFocus={onSelect}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect();
          }
        }}
      >
        <EffectFrame effect={effect} progress={effectProgress(effect, duration)} />
      </g>
      {selected && (
        <rect
          x={effect.x}
          y={effect.y}
          width={effect.width}
          height={effect.height}
          fill="none"
          stroke="#b7ddff"
          strokeWidth={2}
          pointerEvents="none"
        />
      )}
      {editable && drawPath && effect.path && effect.path.points.length < 32 && (
        <rect
          x={effect.x + 24}
          y={effect.y + 96}
          width={effect.width - 48}
          height={effect.height - 112}
          fill="transparent"
          pointerEvents="all"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            const p = point(e);
            if (!p) return;
            onGestureStart();
            onChange({ ...effect, path: { ...effect.path!, points: [...effect.path!.points, p] } });
            onGestureEnd();
          }}
        />
      )}
      {editable &&
        effect.path &&
        effect.path.points.map((p, i) => (
          <circle
            key={i}
            cx={effect.x + 24 + p.x * (effect.width - 48)}
            cy={effect.y + 96 + p.y * (effect.height - 112)}
            r={10}
            fill="#f1c875"
            stroke="#0b1220"
            strokeWidth={2}
            tabIndex={0}
            role="button"
            aria-label={"선 점 " + (i + 1)}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onGestureStart();
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { index: i, pointerId: e.pointerId };
            }}
            onPointerMove={(e) => {
              if (drag.current?.pointerId !== e.pointerId) return;
              e.stopPropagation();
              const p = point(e);
              if (p) move(drag.current.index, p);
            }}
            onPointerUp={(e) => {
              if (drag.current?.pointerId !== e.pointerId) return;
              e.stopPropagation();
              drag.current = undefined;
              onGestureEnd();
            }}
            onPointerCancel={() => {
              drag.current = undefined;
              onGestureEnd();
            }}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 0.05 : 0.01,
                delta: Record<string, Point> = {
                  ArrowLeft: { x: -step, y: 0 },
                  ArrowRight: { x: step, y: 0 },
                  ArrowUp: { x: 0, y: -step },
                  ArrowDown: { x: 0, y: step },
                };
              if (delta[e.key]) {
                e.preventDefault();
                e.stopPropagation();
                onGestureStart();
                move(i, {
                  x: Math.max(0, Math.min(1, p.x + delta[e.key].x)),
                  y: Math.max(0, Math.min(1, p.y + delta[e.key].y)),
                });
                onGestureEnd();
              }
            }}
          />
        ))}
    </g>
  );
}
