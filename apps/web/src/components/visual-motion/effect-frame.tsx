import { useId } from "react";
import { VisualLabel } from "../../app/workspace/visual-explanations/technical-symbols";
import { effectFrame, textUnits } from "./effect-math";
import type { ReviewedEffect, Camera } from "./effect-types";
export function EffectFrame({
  effect,
  progress,
  camera,
  className,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: {
  effect: ReviewedEffect;
  progress: number;
  camera?: Camera;
  className?: string;
  onPointerDown?: React.PointerEventHandler<SVGGElement>;
  onPointerMove?: React.PointerEventHandler<SVGGElement>;
  onPointerUp?: React.PointerEventHandler<SVGGElement>;
}) {
  const id = useId().replace(/:/g, "");
  let frame: ReturnType<typeof effectFrame>;
  try {
    frame = effectFrame(effect, progress, camera);
  } catch {
    return (
      <g>
        <text x={effect.x + 20} y={effect.y + 40} fill="#ee9eab">
          내용과 그림 크기를 확인하세요.
        </text>
      </g>
    );
  }
  return (
    <g
      className={className}
      transform={"translate(" + effect.x + " " + effect.y + ")"}
      data-testid="effect-frame"
      data-effect-kind={effect.kind}
      data-effect-progress={progress}
      pointerEvents={onPointerDown ? "auto" : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <rect width={effect.width} height={effect.height} fill="#0b1220" />
      <VisualLabel
        element={{
          id: "",
          type: "HEADLINE",
          content: effect.title,
          x: 20,
          y: 12,
          width: effect.width - 40,
          height: 68,
          layer: 0,
          locked: false,
          hidden: false,
        }}
        minimumFont={16}
        maximumFont={28}
      />
      <defs>
        <clipPath id={id + "-all"}>
          <rect x={0} y={84} width={effect.width} height={effect.height - 84} />
        </clipPath>
      </defs>
      <g clipPath={"url(#" + id + "-all)"}>
        {frame.primitives.map((p, i) => (
          <g key={i} opacity={p.opacity} clipPath={"url(#" + id + "-" + i + ")"}>
            <defs>
              <clipPath id={id + "-" + i}>
                <rect
                  x={p.clipLeft}
                  y={84}
                  width={Math.max(0, p.clipRight - p.clipLeft)}
                  height={effect.height - 84}
                />
              </clipPath>
            </defs>
            {p.kind === "TEXT" || p.kind === "CODE" ? (
              <>
                {effect.kind === "SCENE_3D" && (
                  <rect
                    x={p.points[0].x - (textUnits(p.text) * p.font + 12) / 2}
                    y={p.points[0].y - p.font - 3}
                    width={textUnits(p.text) * p.font + 12}
                    height={p.font + 8}
                    rx={4}
                    fill="#0b1220"
                  />
                )}
                <text
                  x={p.points[0].x}
                  y={p.points[0].y}
                  fill={p.color}
                  fontSize={p.font}
                  textAnchor={p.kind === "CODE" ? "start" : "middle"}
                  fontFamily={p.kind === "CODE" ? "monospace" : "Arial,sans-serif"}
                  xmlSpace="preserve"
                >
                  {p.text}
                </text>
              </>
            ) : p.kind === "LINE" ? (
              <polyline
                points={p.points.map((point) => point.x + "," + point.y).join(" ")}
                fill="none"
                stroke={p.color}
                strokeWidth={4}
              />
            ) : (
              <polygon
                points={p.points.map((point) => point.x + "," + point.y).join(" ")}
                fill={p.color}
                stroke="#0b1220"
                strokeWidth={1.5}
              />
            )}
          </g>
        ))}
      </g>
    </g>
  );
}
