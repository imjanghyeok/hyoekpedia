export const chartNames = {
  LINE: "선 그래프",
  BAR: "막대 그래프",
  HISTOGRAM: "히스토그램",
  HEATMAP: "히트맵",
  SCATTER: "산점도",
  BOX: "박스플롯",
  AREA: "영역 그래프",
  FLAME: "플레임 그래프",
  SANKEY: "생키 다이어그램",
  NETWORK: "네트워크",
  TREEMAP: "트리맵",
  VIOLIN: "바이올린 플롯",
  RADAR: "레이더",
  WATERFALL: "워터폴",
  TIMELINE: "시간축",
  GANTT: "간트",
} as const;
export type ChartKind = keyof typeof chartNames;
export type ChartRow = {
  label: string;
  series: string | null;
  source: string | null;
  target: string | null;
  parent: string | null;
  values: number[];
};
export type VisualChart = {
  id: string;
  kind: ChartKind;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  xLabel: string | null;
  yLabel: string | null;
  unit: string | null;
  conditions: string | null;
  dataOrigin: "MEASURED" | "ILLUSTRATIVE";
  locked: boolean;
  hidden: boolean;
  rows: ChartRow[];
};
export type ChartPlot = Omit<VisualChart, "id" | "locked" | "hidden"> & {
  calculation: string;
  marks: {
    x: number;
    y: number;
    width: number;
    height: number;
    rowIndexes: number[];
    description: string;
  }[];
};
export const chartColumns: Record<ChartKind, string[]> = {
  LINE: ["x", "y"],
  AREA: ["x", "y"],
  SCATTER: ["x", "y"],
  BAR: ["값"],
  RADAR: ["값"],
  WATERFALL: ["증감값"],
  HISTOGRAM: ["표본"],
  HEATMAP: ["열 번호", "행 번호", "값"],
  BOX: ["원본 표본들"],
  VIOLIN: ["원본 표본들"],
  FLAME: ["시작", "끝", "깊이"],
  SANKEY: ["흐름량"],
  NETWORK: ["가중치"],
  TREEMAP: ["리프 가중치"],
  TIMELINE: ["시작", "끝"],
  GANTT: ["시작", "끝"],
};
export function parseChartNumbers(text: string): number[] | null {
  const parts = text.trim().split(/[\s,]+/);
  if (
    !text.trim() ||
    /(^\s*,|,\s*,|,\s*$)/.test(text) ||
    parts.length > 100 ||
    parts.some(
      (part) =>
        !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(part) ||
        !Number.isFinite(Number(part)) ||
        Math.abs(Number(part)) > 1e9
    )
  )
    return null;
  return parts.map(Number);
}
export function chartStarter(kind: ChartKind, id: string): VisualChart {
  const row = (label: string, values: number[], extra: Partial<ChartRow> = {}): ChartRow => ({
    label,
    values,
    series: null,
    source: null,
    target: null,
    parent: null,
    ...extra,
  });
  let rows: ChartRow[];
  switch (kind) {
    case "LINE":
    case "AREA":
    case "SCATTER":
      rows = [row("A", [0, 2]), row("B", [1, 5]), row("C", [2, 3])];
      break;
    case "HEATMAP":
      rows = [row("A", [0, 0, 2]), row("B", [1, 0, 5]), row("C", [0, 1, 3])];
      break;
    case "BOX":
    case "VIOLIN":
      rows = [row("A", [1, 2, 3, 4, 9]), row("B", [2, 3, 4, 5, 6])];
      break;
    case "SANKEY":
    case "NETWORK":
      rows = [
        row("A→B", [3], { source: "A", target: "B" }),
        row("B→C", [3], { source: "B", target: "C" }),
      ];
      break;
    case "TREEMAP":
      rows = [
        row("묶음", [1]),
        row("A", [2], { parent: "묶음" }),
        row("B", [3], { parent: "묶음" }),
      ];
      break;
    case "FLAME":
      rows = [
        row("전체", [0, 10, 0]),
        row("작업 A", [1, 4, 1], { parent: "전체" }),
        row("작업 B", [5, 9, 1], { parent: "전체" }),
      ];
      break;
    case "GANTT":
    case "TIMELINE":
      rows = [row("작업 A", [0, 4]), row("작업 B", [2, 7])];
      break;
    default:
      rows = [row("A", [2]), row("B", [5]), row("C", [3])];
  }
  return {
    id,
    kind,
    x: 40,
    y: 200,
    width: 1000,
    height: 640,
    title: chartNames[kind],
    xLabel: null,
    yLabel: null,
    unit: null,
    conditions: null,
    dataOrigin: "ILLUSTRATIVE",
    hidden: false,
    locked: false,
    rows,
  };
}
