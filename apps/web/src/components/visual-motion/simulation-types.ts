export const simulationNames = {
  SORT: "삽입 정렬",
  BINARY_SEARCH: "이진 탐색",
  BFS: "너비 우선 탐색",
  DFS: "깊이 우선 탐색",
  DIJKSTRA: "최단 경로",
  HASH_TABLE: "해시테이블",
  LRU: "LRU 캐시",
  CONSISTENT_HASHING: "일관된 해싱",
  BTREE: "B-tree",
  BPLUS_TREE: "B+tree",
  LOAD_BALANCER: "로드밸런서",
  KAFKA: "Kafka 파티션 배정",
  EVENT_LOOP: "이벤트 루프",
} as const;
export type SimulationKind = keyof typeof simulationNames;
export type SimulationInput = {
  workload?: {
    policy: "RR" | "LEAST_CONNECTIONS" | "WEIGHTED_RR";
    serverCount: number;
    weights: number[];
    requests: { arrivalMillis: number; durationMillis: number }[];
  } | null;
  kafka?: { policy: "RANGE" | "ROUND_ROBIN"; partitionCount: number; consumerCount: number } | null;
  program?: {
    tasks: {
      kind: "SYNC" | "MICROTASK" | "TIMER";
      label: string;
      delayMillis: number | null;
      children: number[];
    }[];
  } | null;
  values: number[];
  capacity: number | null;
  target: number | null;
  vertexCount: number | null;
  startVertex: number | null;
  edges: { from: number; to: number; weight: number }[];
  mode: string | null;
  operations?: { action: "INSERT" | "DELETE" | "SELECT"; key: number }[];
};
export type VisualSimulation = {
  id: string;
  kind: SimulationKind;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  conditions: string | null;
  locked: boolean;
  hidden: boolean;
  input: SimulationInput;
};
export type SimulationCell = {
  key: string;
  label: string;
  detail: string;
  value: number;
  x: number;
  y: number;
  width: number;
  height: number;
  shape: "CARD" | "BAR" | "NODE";
  tone: "DEFAULT" | "ACTIVE" | "DONE" | "OUTSIDE" | "MISS";
};
export type SimulationLink = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  active: boolean;
};
export type SimulationTrace = {
  version: string;
  kind: SimulationKind;
  assumptions: string;
  pseudocode: string[];
  input: SimulationInput;
  frames: {
    action: string;
    explanation: string;
    codeLine: number;
    cells: SimulationCell[];
    links: SimulationLink[];
  }[];
  outcome: {
    values: number[];
    metrics: Record<string, number>;
    assignments: number[];
    foundIndex: number | null;
  };
};
export type ReviewedSimulation = Pick<
  VisualSimulation,
  "x" | "y" | "width" | "height" | "title" | "conditions"
> & { trace: SimulationTrace };
export function simulationStarter(kind: SimulationKind, id: string): VisualSimulation {
  const graph = ["BFS", "DFS", "DIJKSTRA"].includes(kind);
  const tree = ["BTREE", "BPLUS_TREE"].includes(kind);
  const system = ["LOAD_BALANCER", "KAFKA", "EVENT_LOOP"].includes(kind);
  return {
    id,
    kind,
    x: 40,
    y: 160,
    width: 1000,
    height: 640,
    title: simulationNames[kind],
    conditions: null,
    locked: false,
    hidden: false,
    input: {
      values:
        graph || tree || system ? [] : kind === "BINARY_SEARCH" ? [-1, 2, 2, 4] : [4, 2, 2, -1],
      capacity: ["LRU", "HASH_TABLE", "CONSISTENT_HASHING"].includes(kind) ? 3 : null,
      target: kind === "BINARY_SEARCH" ? 2 : null,
      vertexCount: graph ? 4 : null,
      startVertex: graph ? 0 : null,
      edges: graph
        ? [
            { from: 0, to: 1, weight: 2 },
            { from: 0, to: 2, weight: 5 },
            { from: 1, to: 2, weight: 1 },
          ]
        : [],
      mode: kind === "CONSISTENT_HASHING" ? "ADD" : null,
      workload:
        kind === "LOAD_BALANCER"
          ? {
              policy: "RR",
              serverCount: 3,
              weights: [],
              requests: [0, 10, 20, 30].map((arrivalMillis) => ({
                arrivalMillis,
                durationMillis: 100,
              })),
            }
          : null,
      kafka: kind === "KAFKA" ? { policy: "RANGE", partitionCount: 8, consumerCount: 3 } : null,
      program:
        kind === "EVENT_LOOP"
          ? {
              tasks: [
                { kind: "SYNC", label: "시작", delayMillis: null, children: [1, 2] },
                { kind: "MICROTASK", label: "Promise", delayMillis: null, children: [] },
                { kind: "TIMER", label: "Timer", delayMillis: 0, children: [] },
                { kind: "SYNC", label: "마지막", delayMillis: null, children: [] },
              ],
            }
          : null,
      operations: tree ? [1, 2, 3, 4, 5, 6].map((key) => ({ action: "INSERT" as const, key })) : [],
    },
  };
}
export function parseSimulationValues(text: string): number[] | null {
  if (!text.trim()) return [];
  const parts = text.trim().split(/[\s,]+/);
  if (
    /(^\s*,|,\s*,|,\s*$)/.test(text) ||
    parts.length > 16 ||
    parts.some((part) => !/^[+-]?\d+$/.test(part) || Math.abs(Number(part)) > 1e6)
  )
    return null;
  return parts.map(Number);
}
