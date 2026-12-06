"use client";
import { useEffect, useState } from "react";
import type { ChartPlot, VisualChart } from "../../../components/visual-motion/chart-types";
export type ChartPreview = { svg: string; plot: ChartPlot };
type PreviewState = {
  fingerprint: string;
  value?: ChartPreview;
  error?: string;
  imageUrl?: string;
};
export function useChartPreview(chart: VisualChart | undefined, headers: Record<string, string>) {
  const fingerprint = chart ? JSON.stringify(chart) : "";
  const [state, setState] = useState<PreviewState>({ fingerprint: "" });
  const headerName = Object.keys(headers)[0],
    headerValue = headers[headerName];
  useEffect(() => {
    if (!fingerprint) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/workspace/visual-chart-preview", {
          method: "POST",
          headers: { "Content-Type": "application/json", [headerName]: headerValue },
          body: fingerprint,
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(
            response.status === 401 || response.status === 403
              ? "로그인과 연결 상태를 확인하세요."
              : "입력 열·값·참조·글자 공간을 확인하세요. 원본 수정은 유지됩니다."
          );
        }
        const value = (await response.json()) as ChartPreview;
        if (!controller.signal.aborted) {
          const imageUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(value.svg)}`;
          setState({ fingerprint, value, imageUrl });
        }
      } catch (error) {
        if (!controller.signal.aborted)
          setState({
            fingerprint,
            error: error instanceof Error ? error.message : "미리보기를 계산하지 못했습니다.",
          });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fingerprint, headerName, headerValue]);
  return state.fingerprint === fingerprint ? state : { fingerprint };
}
