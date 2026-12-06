"use client";
import { useId } from "react";
import {
  systemKinds,
  systemDraft,
  parseSystemDraft,
  SystemInputFields,
  type SystemDraft,
} from "./system-simulation-input";
import type { SimulationInput, SimulationKind } from "./simulation-types";
import { parseSimulationValues } from "./simulation-types";
export type SimulationDraft = {
  system?: SystemDraft;
  values: string;
  capacity: string;
  target: string;
  vertexCount: string;
  startVertex: string;
  edges: string;
  mode: string;
  operations: string;
};
export function simulationDraft(input: SimulationInput): SimulationDraft {
  return {
    system: systemDraft(input),
    values: input.values.join(", "),
    capacity: input.capacity?.toString() ?? "",
    target: input.target?.toString() ?? "",
    vertexCount: input.vertexCount?.toString() ?? "",
    startVertex: input.startVertex?.toString() ?? "",
    edges: input.edges.map((edge) => [edge.from, edge.to, edge.weight].join(", ")).join("\n"),
    mode: input.mode ?? "",
    operations: (input.operations ?? [])
      .map((operation) => operation.action + " " + operation.key)
      .join("\n"),
  };
}
export function parseSimulationDraft(
  kind: SimulationKind,
  draft: SimulationDraft
): SimulationInput | null {
  if (systemKinds.includes(kind)) return parseSystemDraft(kind, draft.system);
  const integer = (text: string) =>
    /^[+-]?\d+$/.test(text.trim()) && Math.abs(Number(text)) <= 1e6 ? Number(text) : null;
  const graph = ["BFS", "DFS", "DIJKSTRA"].includes(kind);
  const tree = ["BTREE", "BPLUS_TREE"].includes(kind);
  const operations: NonNullable<SimulationInput["operations"]> = [];
  const live = new Set<number>();
  if (tree && draft.operations.trim()) {
    const lines = draft.operations.trim().split(/\n/);
    if (lines.length > 32) return null;
    for (const line of lines) {
      const match = /^(INSERT|DELETE|SELECT)\s+([+-]?\d+)\s*$/i.exec(line.trim());
      if (!match) return null;
      const key = integer(match[2]);
      if (key === null) return null;
      const action = match[1].toUpperCase() as "INSERT" | "DELETE" | "SELECT";
      operations.push({ action, key });
      if (action === "INSERT") live.add(key);
      if (action === "DELETE") live.delete(key);
      if (live.size > 16) return null;
    }
  }
  const values = parseSimulationValues(draft.values);
  if (!values) return null;
  const capacity = ["LRU", "HASH_TABLE", "CONSISTENT_HASHING"].includes(kind)
    ? integer(draft.capacity)
    : null;
  if (
    ["LRU", "HASH_TABLE", "CONSISTENT_HASHING"].includes(kind) &&
    (capacity === null || capacity < 1 || capacity > 8)
  )
    return null;
  const target =
    ["BINARY_SEARCH", "HASH_TABLE", "CONSISTENT_HASHING"].includes(kind) && draft.target.trim()
      ? integer(draft.target)
      : null;
  if (
    draft.target.trim() &&
    ["BINARY_SEARCH", "HASH_TABLE", "CONSISTENT_HASHING"].includes(kind) &&
    target === null
  )
    return null;
  if (
    kind === "BINARY_SEARCH" &&
    (target === null || values.some((value, index) => index > 0 && value < values[index - 1]))
  )
    return null;
  const vertexCount = graph ? integer(draft.vertexCount) : null,
    startVertex = graph && draft.startVertex.trim() ? integer(draft.startVertex) : null;
  if (
    graph &&
    (vertexCount === null ||
      vertexCount < 0 ||
      vertexCount > 12 ||
      (vertexCount === 0
        ? startVertex !== null
        : startVertex === null || startVertex < 0 || startVertex >= vertexCount))
  )
    return null;
  const edges: SimulationInput["edges"] = [];
  if (graph && draft.edges.trim()) {
    const rows = draft.edges.trim().split(/\n/);
    if (rows.length > 48) return null;
    for (const row of rows) {
      const parts = row.trim().split(/[\s,]+/);
      if (parts.length !== 3 || parts.some((part) => !part)) return null;
      const from = integer(parts[0]),
        to = integer(parts[1]),
        weight = Number(parts[2]);
      if (
        from === null ||
        to === null ||
        from < 0 ||
        to < 0 ||
        from >= vertexCount! ||
        to >= vertexCount! ||
        from === to ||
        !/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(parts[2]) ||
        !Number.isFinite(weight) ||
        weight < 0 ||
        weight > 1e6 ||
        edges.some((edge) => edge.from === from && edge.to === to)
      )
        return null;
      edges.push({ from, to, weight });
    }
  }
  const mode = kind === "CONSISTENT_HASHING" ? draft.mode : null;
  if (
    kind === "CONSISTENT_HASHING" &&
    (!["NONE", "ADD", "REMOVE"].includes(mode!) ||
      (mode === "ADD" && (capacity! >= 8 || target !== null)) ||
      (mode === "REMOVE" &&
        (capacity! <= 1 || target === null || target < 0 || target >= capacity!)) ||
      (mode === "NONE" && target !== null))
  )
    return null;
  return {
    values: graph || tree ? [] : values,
    capacity,
    target,
    vertexCount,
    startVertex,
    edges,
    mode,
    operations,
    workload: null,
    kafka: null,
    program: null,
  };
}
export function SimulationInputFields({
  kind,
  draft,
  onChange,
  disabled = false,
}: {
  kind: SimulationKind;
  draft: SimulationDraft;
  onChange: (draft: SimulationDraft) => void;
  disabled?: boolean;
}) {
  const graph = ["BFS", "DFS", "DIJKSTRA"].includes(kind);
  const tree = ["BTREE", "BPLUS_TREE"].includes(kind);
  const hintId = useId();
  const operationsId = useId();
  const edgesId = useId();
  const field = (key: Exclude<keyof SimulationDraft, "system">, label: string) => (
    <label key={key}>
      {label}
      <input
        value={draft[key]}
        maxLength={key === "values" ? 300 : 16}
        disabled={disabled}
        onChange={(event) => onChange({ ...draft, [key]: event.target.value })}
      />
    </label>
  );
  return (
    <fieldset disabled={disabled}>
      <legend>입력</legend>
      {systemKinds.includes(kind) && draft.system && (
        <SystemInputFields
          kind={kind}
          draft={draft.system}
          onChange={(system) => onChange({ ...draft, system })}
        />
      )}
      {tree && (
        <div>
          <label htmlFor={operationsId}>트리 작업 (한 줄에 INSERT·DELETE·SELECT와 키)</label>
          <textarea
            id={operationsId}
            rows={8}
            value={draft.operations}
            maxLength={2000}
            aria-describedby={hintId}
            onChange={(event) => onChange({ ...draft, operations: event.target.value })}
          />
          <small id={hintId}>
            예: INSERT 1, DELETE 1, SELECT 1을 각각 새 줄에 적습니다. 최대 32작업·16개 키입니다.
          </small>
        </div>
      )}
      {!graph &&
        !tree &&
        !systemKinds.includes(kind) &&
        field("values", kind === "LRU" ? "접근 순서 (쉼표로 구분)" : "숫자 목록 (최대 16개)")}
      {["LRU", "HASH_TABLE", "CONSISTENT_HASHING"].includes(kind) &&
        field(
          "capacity",
          kind === "HASH_TABLE"
            ? "버킷 수 (1~8)"
            : kind === "LRU"
              ? "캐시 용량 (1~8)"
              : "서버 수 (1~8)"
        )}
      {["BINARY_SEARCH", "HASH_TABLE"].includes(kind) &&
        field("target", kind === "HASH_TABLE" ? "찾을 값 (선택)" : "찾을 값")}
      {graph && (
        <>
          {field("vertexCount", "정점 수 (0~12)")}
          {field("startVertex", "시작 정점 (0부터)")}
          <div>
            <label htmlFor={edgesId}>간선 (출발, 도착, 가중치 · 한 줄에 하나)</label>
            <textarea
              id={edgesId}
              rows={5}
              value={draft.edges}
              maxLength={3000}
              onChange={(event) => onChange({ ...draft, edges: event.target.value })}
            />
          </div>
        </>
      )}
      {kind === "CONSISTENT_HASHING" && (
        <>
          <label>
            서버 변경
            <select
              value={draft.mode}
              onChange={(event) => onChange({ ...draft, mode: event.target.value, target: "" })}
            >
              <option value="NONE">변경 없음</option>
              <option value="ADD">서버 하나 추가</option>
              <option value="REMOVE">서버 하나 제거</option>
            </select>
          </label>
          {draft.mode === "REMOVE" && field("target", "제거할 서버 번호 (0부터)")}
        </>
      )}
      {kind === "BINARY_SEARCH" && <p>오름차순 목록에서 같은 값이 여러 개면 첫 위치를 찾습니다.</p>}
      {graph && (
        <p>방향이 있는 간선입니다. 자기 연결·중복 간선은 받지 않습니다. 가중치는 0 이상입니다.</p>
      )}
      {!parseSimulationDraft(kind, draft) && (
        <p role="alert">입력 값과 관계를 확인하세요. 입력 문구는 유지되며 저장을 막습니다.</p>
      )}
    </fieldset>
  );
}
