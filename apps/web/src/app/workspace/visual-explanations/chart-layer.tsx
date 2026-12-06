"use client";
import { useState } from "react";
import type { VisualChart } from "../../../components/visual-motion/chart-types";
import { useChartPreview } from "./chart-preview";
export function ChartLayer({
  chart,
  headers,
  onSelect,
}: {
  chart: VisualChart;
  headers: Record<string, string>;
  onSelect: () => void;
}) {
  const preview = useChartPreview(chart, headers);
  const [loaded, setLoaded] = useState<string>();
  const [failed, setFailed] = useState<string>();
  if (chart.hidden) return null;
  const ready = !!preview.imageUrl && loaded === preview.imageUrl;
  return (
    <g
      tabIndex={0}
      role="button"
      aria-label={`데이터 그래프: ${chart.title}`}
      data-chart-image-ready={ready ? "true" : "false"}
      onClick={onSelect}
      onFocus={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
    >
      {preview.imageUrl && (
        <image
          href={preview.imageUrl}
          x={chart.x}
          y={chart.y}
          width={chart.width}
          height={chart.height}
          onLoad={() => setLoaded(preview.imageUrl)}
          onError={() => setFailed(preview.imageUrl)}
        />
      )}
      {!ready && (
        <>
          <rect
            x={chart.x}
            y={chart.y}
            width={chart.width}
            height={chart.height}
            fill="#0b1220"
            stroke="#56738b"
          />
          <text x={chart.x + 20} y={chart.y + 40} fill="#9cc7ff" fontSize={24}>
            {failed === preview.imageUrl && failed
              ? "미리보기 이미지를 표시하지 못했습니다."
              : (preview.error ?? "데이터 그래프 계산 중…")}
          </text>
        </>
      )}
    </g>
  );
}
