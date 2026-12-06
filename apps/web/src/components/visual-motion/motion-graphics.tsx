import {
  visualLabelLayout,
  VisualLabel,
} from "../../app/workspace/visual-explanations/technical-symbols";
import { motionColors } from "./motion-timeline";

export type GraphicKeyframe = { timeMillis: number; value: number; text: string };
export type MotionGraphic = {
  kind: "QUEUE" | "COUNTER" | "LINE_CHART" | "STATE" | "CONNECTOR" | "STACK";
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  unit: string;
  maxValue: number;
  color: keyof typeof motionColors;
  interpolation?: "LINEAR" | "STEP";
  orientation?: "HORIZONTAL" | "VERTICAL";
  keyframes: GraphicKeyframe[];
};

export function graphicProblem(graphic: MotionGraphic, duration: number): string | null {
  const minimumWidth =
    graphic.kind === "LINE_CHART"
      ? 480
      : graphic.kind === "CONNECTOR"
        ? graphic.orientation === "VERTICAL"
          ? 160
          : 120
        : 240;
  const minimumHeight =
    graphic.kind === "QUEUE" ||
    graphic.kind === "LINE_CHART" ||
    (graphic.kind === "CONNECTOR" && graphic.orientation === "VERTICAL")
      ? 240
      : 160;
  if (!Number.isFinite(graphic.maxValue) || graphic.maxValue <= 0 || graphic.maxValue > 1000000)
    return "최대값은 0보다 크고 1,000,000 이하여야 합니다.";
  if (![graphic.x, graphic.y, graphic.width, graphic.height].every(Number.isFinite))
    return "위치와 크기는 숫자로 입력하세요.";
  if (
    graphic.x < 0 ||
    graphic.y < 0 ||
    graphic.width < minimumWidth ||
    graphic.height < minimumHeight ||
    graphic.x + graphic.width > 1080 ||
    graphic.y + graphic.height > 1920
  )
    return `캔버스 안에 배치하세요. 이 표현의 최소 크기는 ${minimumWidth} × ${minimumHeight}입니다.`;
  if (
    duration <= 0 ||
    duration > 60000 ||
    !graphic.keyframes.length ||
    graphic.keyframes.length > 20 ||
    graphic.keyframes[0].timeMillis !== 0
  )
    return "60초 이하 장면에 0부터 시작하는 1~20개의 시점이 필요합니다.";
  if (!graphic.label.trim()) return "무엇을 보여주는지 그래픽 이름을 입력하세요.";
  const heading =
    graphic.label + (graphic.kind === "LINE_CHART" && graphic.unit ? ` (${graphic.unit})` : "");
  if (!visualLabelLayout(heading, graphic.width - 40, 84, 32))
    return "이름이 작아지지 않도록 너비를 늘리거나 짧게 적으세요.";
  if (
    graphic.kind === "STACK" &&
    (!Number.isInteger(graphic.maxValue) ||
      graphic.maxValue > 20 ||
      graphic.height < 128 + graphic.maxValue * 52)
  )
    return "스택은 최대20개, 각 항목 공간52px 이상으로 배치하세요.";
  for (let i = 0; i < graphic.keyframes.length; i++) {
    const frame = graphic.keyframes[i],
      previous = graphic.keyframes[i - 1];
    if (graphic.kind === "STACK") {
      const entries = frame.text ? frame.text.split("\n") : [];
      if (
        !Number.isInteger(frame.value) ||
        entries.length !== frame.value ||
        entries.some(
          (entry) =>
            !entry.trim() ||
            !visualLabelLayout(
              entry,
              graphic.width - 40,
              (graphic.height - 128) / graphic.maxValue - 8,
              32
            )
        )
      )
        return "스택 개수와 줄별 항목을 맞추고 글자 공간을 확보하세요.";
    }
    if (
      graphic.kind === "CONNECTOR" &&
      (graphic.maxValue !== 1 || (frame.value !== 0 && frame.value !== 1))
    )
      return "관계는 최대값 1, 각 시점은 연결(1) 또는 해제(0)입니다.";
    if (
      graphic.kind === "STATE" &&
      frame.text &&
      !visualLabelLayout(frame.text, graphic.width - 40, graphic.height - 96, 32)
    )
      return "설명 글자가 작아지지 않도록 너비·높이를 늘리거나 문장을 줄이세요.";
    if (!Number.isFinite(frame.value) || frame.value < 0 || frame.value > graphic.maxValue)
      return "각 값은 0부터 최대값 사이여야 합니다.";
    if (
      !Number.isInteger(frame.timeMillis) ||
      frame.timeMillis > duration ||
      frame.timeMillis < 0 ||
      (previous &&
        (frame.timeMillis <= previous.timeMillis ||
          ((graphic.kind === "QUEUE" || graphic.kind === "CONNECTOR" || graphic.kind === "STACK") &&
            frame.timeMillis - previous.timeMillis < 500)))
    )
      return "시점은 오름차순이어야 합니다. 큐 변화는 500ms 이상 간격을 두세요.";
  }
  if (graphic.kind === "COUNTER" || graphic.kind === "QUEUE") {
    const largest = Math.max(...graphic.keyframes.map((frame) => frame.value));
    const worst =
      graphicNumber(largest) +
      ((graphic.interpolation ?? "LINEAR") === "LINEAR" && Number.isInteger(largest) ? ".0" : "") +
      " " +
      graphic.unit;
    const height = graphic.kind === "QUEUE" ? 60 : graphic.height - 96;
    if (
      !visualLabelLayout(worst, graphic.width - 40, height, 32) ||
      (graphic.kind === "QUEUE" &&
        !visualLabelLayout(`60.0s · ${worst}`, graphic.width - 40, 60, 32))
    )
      return "값과 단위가 작아지지 않도록 너비·높이를 늘리세요.";
  }
  return null;
}

/** Numeric tracks interpolate; narrative/state tracks hold until the next keyframe. */
export function graphicFrame(graphic: MotionGraphic, time: number) {
  const frames = graphic.keyframes;
  let previous = frames[0];
  for (const next of frames.slice(1)) {
    if (time < next.timeMillis) {
      const fraction = Math.max(
        0,
        Math.min(1, (time - previous.timeMillis) / (next.timeMillis - previous.timeMillis))
      );
      return {
        value:
          graphic.kind === "STATE" ||
          graphic.kind === "CONNECTOR" ||
          graphic.kind === "STACK" ||
          graphic.interpolation === "STEP"
            ? previous.value
            : previous.value + (next.value - previous.value) * fraction,
        text: previous.text,
      };
    }
    previous = next;
  }
  return { value: previous.value, text: previous.text };
}

function label(graphic: MotionGraphic, content: string, offset: number, height: number) {
  return (
    <VisualLabel
      element={{
        id: "",
        type: "TEXT",
        content,
        x: graphic.x + 20,
        y: graphic.y + offset,
        width: graphic.width - 40,
        height,
        layer: 0,
        hidden: false,
        locked: false,
      }}
      minimumFont={32}
      maximumFont={graphic.kind === "COUNTER" && offset === 96 ? 72 : 32}
    />
  );
}
export const graphicNumber = (value: number) =>
  Number.isInteger(value) ? String(value) : (Math.floor(value * 10 + 0.5) / 10).toFixed(1);

export function graphicReferenceMillis(graphics: MotionGraphic[], duration: number) {
  const queue = graphics.find((graphic) => graphic.kind === "QUEUE");
  return queue
    ? queue.keyframes.reduce((peak, frame) => (frame.value > peak.value ? frame : peak)).timeMillis
    : duration;
}

export function MotionGraphicView({
  graphic,
  time,
  duration,
  reference = false,
}: {
  graphic: MotionGraphic;
  time: number;
  duration: number;
  reference?: boolean;
}) {
  if (graphicProblem(graphic, duration)) return null;
  const frame = graphicFrame(graphic, time);
  const color = motionColors[graphic.color];
  const top = graphic.y + 96;
  const left = graphic.x + 180,
    right = graphic.x + graphic.width - 24,
    bottom = graphic.y + graphic.height - 56;
  const x = (t: number) => left + ((right - left) * t) / duration;
  const y = (v: number) => bottom - ((bottom - top) * v) / graphic.maxValue;
  const vertical = graphic.orientation === "VERTICAL";
  const startX = vertical ? graphic.x + graphic.width - 16 : graphic.x + 8;
  const startY = vertical ? graphic.y + 8 : graphic.y + graphic.height / 2;
  const endX = vertical ? startX : graphic.x + graphic.width - 18;
  const endY = vertical ? graphic.y + graphic.height - 18 : startY;
  const stackSlot = Math.floor((graphic.height - 128) / graphic.maxValue);
  const stackEntries = frame.text ? frame.text.split("\n") : [];
  const width = (graphic.width - 72) / 10,
    height = Math.max(8, (graphic.height - 160) / 4 - 6);
  return (
    <g data-testid="explanation-graphic" data-kind={graphic.kind}>
      {graphic.kind === "CONNECTOR" ? (
        <rect
          data-testid="connector-mask"
          x={graphic.x}
          y={graphic.y + 2}
          width={graphic.width}
          height={graphic.height - 4}
          fill="#0b1220"
        />
      ) : (
        <rect
          x={graphic.x}
          y={graphic.y}
          width={graphic.width}
          height={graphic.height}
          rx={20}
          fill="#111d30"
          stroke="#293c55"
          strokeWidth={2}
        />
      )}
      {label(
        graphic,
        graphic.label + (graphic.kind === "LINE_CHART" && graphic.unit ? ` (${graphic.unit})` : ""),
        graphic.kind === "CONNECTOR" && vertical ? (graphic.height - 144) / 2 : 0,
        84
      )}
      {graphic.kind === "STACK" ? (
        <>
          {stackEntries.length === 0 && label(graphic, "빈 stack", 96, graphic.height - 96)}
          {stackEntries.map((entry, i) => {
            const y = graphic.y + graphic.height - 24 - (stackEntries.length - i) * stackSlot;
            return (
              <g key={i}>
                <rect
                  x={graphic.x + 20}
                  y={y}
                  width={graphic.width - 40}
                  height={stackSlot - 8}
                  rx={12}
                  fill="#1f3c50"
                  stroke={color}
                  strokeWidth={2}
                />
                <VisualLabel
                  element={{
                    id: "",
                    type: "TEXT",
                    content: entry,
                    x: graphic.x + 20,
                    y,
                    width: graphic.width - 40,
                    height: stackSlot - 8,
                    layer: 0,
                    hidden: false,
                    locked: false,
                  }}
                  minimumFont={32}
                  centered
                />
              </g>
            );
          })}
        </>
      ) : graphic.kind === "CONNECTOR" ? (
        <>
          <line
            x1={startX}
            y1={startY}
            x2={endX}
            y2={endY}
            stroke={color}
            strokeWidth={4}
            strokeDasharray={frame.value > 0 ? undefined : "8 8"}
            opacity={frame.value > 0 ? 1 : 0.3}
          />
          {frame.value > 0 && (
            <path
              d={`M${vertical ? endX - 8 : endX - 6} ${vertical ? endY - 6 : endY - 8}L${vertical ? endX : endX + 10} ${vertical ? endY + 10 : endY}L${vertical ? endX + 8 : endX - 6} ${vertical ? endY - 6 : endY + 8}`}
              fill="none"
              stroke={color}
              strokeWidth={4}
            />
          )}
          {label(
            graphic,
            frame.value > 0 ? "연결" : "해제",
            vertical ? (graphic.height - 144) / 2 + 84 : graphic.height - 48,
            48
          )}
        </>
      ) : graphic.kind === "QUEUE" ? (
        <>
          {Array.from({ length: 40 }, (_, i) => (
            <rect
              key={i}
              x={graphic.x + (i % 10) * (width + 8)}
              y={top + Math.floor(i / 10) * (height + 6)}
              width={width}
              height={height}
              rx={4}
              fill={color}
              opacity={i < Math.ceil((frame.value / graphic.maxValue) * 40) ? 1 : 0.08}
            />
          ))}
          {label(
            graphic,
            `${reference ? `${graphicNumber(time / 1000)}s · ` : ""}${graphicNumber(frame.value)} ${graphic.unit}`,
            graphic.height - 60,
            60
          )}
        </>
      ) : graphic.kind === "LINE_CHART" ? (
        <>
          <path
            d={`M${left} ${top}V${bottom}H${right}`}
            fill="none"
            stroke="#6385b2"
            strokeWidth={2}
          />
          <polyline
            points={graphic.keyframes
              .flatMap((f, i) =>
                i > 0 && graphic.interpolation === "STEP"
                  ? [
                      `${x(f.timeMillis)},${y(graphic.keyframes[i - 1].value)}`,
                      `${x(f.timeMillis)},${y(f.value)}`,
                    ]
                  : [`${x(f.timeMillis)},${y(f.value)}`]
              )
              .join(" ")}
            fill="none"
            stroke={color}
            strokeWidth={5}
          />
          <g fill="#e7eef8" fontFamily="Arial,sans-serif" fontSize={32}>
            <text x={left - 12} y={top + 10} textAnchor="end">
              {graphicNumber(graphic.maxValue)}
            </text>
            <text x={left - 12} y={bottom} textAnchor="end">
              0
            </text>
            <text x={left} y={bottom + 40}>
              0
            </text>
            <text x={right} y={bottom + 40} textAnchor="end">
              {graphicNumber(duration / 1000)} s
            </text>
          </g>
          {!reference && (
            <>
              <path d={`M${x(time)} ${top}V${bottom}`} stroke="#6385b2" strokeWidth={2} />
              <circle cx={x(time)} cy={y(frame.value)} r={9} fill={color} />
            </>
          )}
        </>
      ) : (
        label(
          graphic,
          graphic.kind === "STATE" ? frame.text : `${graphicNumber(frame.value)} ${graphic.unit}`,
          96,
          graphic.height - 96
        )
      )}
    </g>
  );
}
