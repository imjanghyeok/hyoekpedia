"use client";
import { useEffect, useState } from "react";
import type {
  ReviewedSimulation,
  VisualSimulation,
} from "../../../components/visual-motion/simulation-types";
export function SimulationLayer({
  simulation,
  headers,
  onSelect,
}: {
  simulation: VisualSimulation;
  headers: Record<string, string>;
  onSelect: () => void;
}) {
  const fingerprint = JSON.stringify(simulation),
    headerName = Object.keys(headers)[0],
    headerValue = headers[headerName];
  const [state, setState] = useState<{ fingerprint: string; url?: string; error?: string }>({
    fingerprint: "",
  });
  const [loaded, setLoaded] = useState<string>();
  const [failed, setFailed] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/workspace/visual-simulation-preview", {
          method: "POST",
          headers: { "Content-Type": "application/json", [headerName]: headerValue },
          body: fingerprint,
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("입력값과 범위를 확인하세요. 수정한 입력은 유지됩니다.");
        const result = (await response.json()) as { svg: string; simulation: ReviewedSimulation };
        if (!controller.signal.aborted)
          setState({
            fingerprint,
            url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.svg)}`,
          });
      } catch (error) {
        if (!controller.signal.aborted)
          setState({
            fingerprint,
            error: error instanceof Error ? error.message : "계산하지 못했습니다.",
          });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fingerprint, headerName, headerValue]);
  if (simulation.hidden) return null;
  const current = state.fingerprint === fingerprint ? state : { fingerprint },
    ready = !!current.url && loaded === current.url;
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`알고리즘: ${simulation.title}`}
      data-simulation-image-ready={ready ? "true" : "false"}
      onClick={onSelect}
      onFocus={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
    >
      {current.url && (
        <image
          href={current.url}
          x={simulation.x}
          y={simulation.y}
          width={simulation.width}
          height={simulation.height}
          onLoad={() => setLoaded(current.url)}
          onError={() => setFailed(current.url)}
        />
      )}
      {!ready && (
        <>
          <rect
            x={simulation.x}
            y={simulation.y}
            width={simulation.width}
            height={simulation.height}
            fill="#0b1220"
            stroke="#56738b"
          />
          <text x={simulation.x + 20} y={simulation.y + 40} fill="#9cc7ff" fontSize={22}>
            {failed === current.url && failed
              ? "미리보기 이미지를 표시하지 못했습니다."
              : (current.error ?? "알고리즘 계산 중…")}
          </text>
        </>
      )}
    </g>
  );
}
