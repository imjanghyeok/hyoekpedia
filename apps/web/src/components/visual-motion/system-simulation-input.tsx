"use client";
import { useId } from "react";
import type { SimulationInput, SimulationKind } from "./simulation-types";
export type SystemDraft = {
  policy: string;
  servers: string;
  weights: string;
  requests: string;
  partitions: string;
  consumers: string;
  tasks: {
    kind: "SYNC" | "MICROTASK" | "TIMER";
    label: string;
    delay: string;
    parent: string;
    order: string;
  }[];
};
export const systemKinds = ["LOAD_BALANCER", "KAFKA", "EVENT_LOOP"];
export function systemDraft(input: SimulationInput): SystemDraft {
  return {
    policy: input.workload?.policy ?? input.kafka?.policy ?? "RR",
    servers: String(input.workload?.serverCount ?? 3),
    weights: (input.workload?.weights ?? [1, 1, 1]).join(", "),
    requests: (input.workload?.requests ?? [])
      .map((r) => r.arrivalMillis + ", " + r.durationMillis)
      .join("\n"),
    partitions: String(input.kafka?.partitionCount ?? 8),
    consumers: String(input.kafka?.consumerCount ?? 3),
    tasks: (input.program?.tasks ?? []).map((task, index) => ({
      kind: task.kind,
      label: task.label,
      delay: String(task.delayMillis ?? 0),
      order: String(
        (input.program?.tasks.find((p) => p.children.includes(index))?.children.indexOf(index) ??
          index) + 1
      ),
      parent: String(input.program?.tasks.findIndex((p) => p.children.includes(index)) ?? -1),
    })),
  };
}
function integer(text: string, min: number, max: number) {
  const n = Number(text);
  return /^[+-]?\d+$/.test(text.trim()) && Number.isSafeInteger(n) && n >= min && n <= max
    ? n
    : null;
}
export function parseSystemDraft(
  kind: SimulationKind,
  draft?: SystemDraft
): SimulationInput | null {
  if (!draft) return null;
  const input: SimulationInput = {
    values: [],
    capacity: null,
    target: null,
    vertexCount: null,
    startVertex: null,
    edges: [],
    mode: null,
    operations: [],
    workload: null,
    kafka: null,
    program: null,
  };
  if (kind === "LOAD_BALANCER") {
    if (!["RR", "LEAST_CONNECTIONS", "WEIGHTED_RR"].includes(draft.policy)) return null;
    const serverCount = integer(draft.servers, 1, 8);
    if (serverCount === null) return null;
    const weights =
      draft.policy === "WEIGHTED_RR"
        ? draft.weights
            .trim()
            .split(/[\s,]+/)
            .map((v) => integer(v, 1, 10))
        : [];
    if (
      weights.some((v) => v === null) ||
      (draft.policy === "WEIGHTED_RR" && weights.length !== serverCount) ||
      (/(^\s*,|,\s*,|,\s*$)/.test(draft.weights) && draft.policy === "WEIGHTED_RR")
    )
      return null;
    const requests: NonNullable<SimulationInput["workload"]>["requests"] = [];
    const rows = draft.requests.trim() ? draft.requests.trim().split("\n") : [];
    if (rows.length > 16) return null;
    for (const row of rows) {
      const parts = row.trim().split(/\s*,\s*/);
      if (parts.length !== 2) return null;
      const arrivalMillis = integer(parts[0], 0, 60000),
        durationMillis = integer(parts[1], 1, 60000);
      if (arrivalMillis === null || durationMillis === null) return null;
      requests.push({ arrivalMillis, durationMillis });
    }
    input.workload = {
      policy: draft.policy as NonNullable<SimulationInput["workload"]>["policy"],
      serverCount,
      weights: weights as number[],
      requests,
    };
  } else if (kind === "KAFKA") {
    if (!["RANGE", "ROUND_ROBIN"].includes(draft.policy)) return null;
    const partitionCount = integer(draft.partitions, 1, 16),
      consumerCount = integer(draft.consumers, 1, 8);
    if (partitionCount === null || consumerCount === null) return null;
    input.kafka = {
      policy: draft.policy as "RANGE" | "ROUND_ROBIN",
      partitionCount,
      consumerCount,
    };
  } else if (kind === "EVENT_LOOP") {
    if (draft.tasks.length > 16) return null;
    const tasks: NonNullable<SimulationInput["program"]>["tasks"] = [];
    const parents: number[] = [];
    const orders: number[] = [];
    for (const task of draft.tasks) {
      const order = integer(task.order, 1, 16);
      const parent = integer(task.parent, -1, draft.tasks.length - 1);
      const delayMillis = task.kind === "TIMER" ? integer(task.delay, 0, 60000) : null;
      if (
        order === null ||
        parent === null ||
        !["SYNC", "MICROTASK", "TIMER"].includes(task.kind) ||
        !task.label.trim() ||
        task.label.length > 12 ||
        /[<>\u0000-\u001f\u007f]/.test(task.label) ||
        (task.kind === "TIMER" && delayMillis === null)
      )
        return null;
      parents.push(parent);
      orders.push(order!);
      tasks.push({ kind: task.kind, label: task.label, delayMillis, children: [] });
    }
    for (let i = 0; i < tasks.length; i++) {
      const seen = new Set<number>();
      for (let p = i; p !== -1; p = parents[p]) {
        if (seen.has(p)) return null;
        seen.add(p);
      }
      if (parents[i] !== -1) {
        if (tasks[parents[i]].children.some((child) => orders[child] === orders[i])) return null;
        tasks[parents[i]].children.push(i);
      }
    }
    tasks.forEach((task) => task.children.sort((a, b) => orders[a] - orders[b]));
    input.program = { tasks };
  } else return null;
  return input;
}
export function SystemInputFields({
  kind,
  draft,
  onChange,
}: {
  kind: SimulationKind;
  draft: SystemDraft;
  onChange: (draft: SystemDraft) => void;
}) {
  const requestsId = useId();
  const field = (key: "servers" | "weights" | "partitions" | "consumers", label: string) => (
    <label>
      {label}
      <input
        value={draft[key]}
        maxLength={60}
        onChange={(e) => onChange({ ...draft, [key]: e.target.value })}
      />
    </label>
  );
  const policies =
    kind === "KAFKA"
      ? [
          ["RANGE", "연속 구간 배정"],
          ["ROUND_ROBIN", "순환 배정"],
        ]
      : [
          ["RR", "순환 배정"],
          ["LEAST_CONNECTIONS", "진행 연결이 적은 서버"],
          ["WEIGHTED_RR", "가중 순환 배정"],
        ];
  return (
    <>
      {kind !== "EVENT_LOOP" && (
        <label>
          배정 방식
          <select
            value={draft.policy}
            onChange={(e) => onChange({ ...draft, policy: e.target.value })}
          >
            {policies.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind === "LOAD_BALANCER" && (
        <>
          {field("servers", "서버 수 (1~8)")}
          {draft.policy === "WEIGHTED_RR" &&
            field("weights", "서버별 가중치 (쉼표로 구분, 각각 1~10)")}
          <label htmlFor={requestsId}>요청 (도착 시간, 처리 시간 · ms)</label>
          <textarea
            id={requestsId}
            rows={6}
            maxLength={1000}
            value={draft.requests}
            onChange={(e) => onChange({ ...draft, requests: e.target.value })}
          />
          <small>
            한 줄에 요청 하나입니다. 예: 0, 100. 같은 도착 시각은 입력 순서로 배정합니다.
          </small>
        </>
      )}
      {kind === "KAFKA" && (
        <>
          {field("partitions", "파티션 수 (1~16)")}
          {field("consumers", "소비자 수 (1~8)")}
          <small>하나의 토픽을 모두 구독한 소비자 그룹의 배정입니다.</small>
        </>
      )}
      {kind === "EVENT_LOOP" && (
        <>
          <p>
            작업을 추가하고 종류를 선택하세요. “등록하는 작업”을 지정하면 그 작업 안에서 등록됩니다.
            시작 작업은 위에서 아래 순서입니다.
          </p>
          {draft.tasks.map((task, index) => (
            <fieldset key={index}>
              <legend>작업 {index + 1}</legend>
              <label>
                이름
                <input
                  value={task.label}
                  maxLength={12}
                  onChange={(e) =>
                    onChange({
                      ...draft,
                      tasks: draft.tasks.map((t, i) =>
                        i === index ? { ...t, label: e.target.value } : t
                      ),
                    })
                  }
                />
              </label>
              <label>
                종류
                <select
                  value={task.kind}
                  onChange={(e) =>
                    onChange({
                      ...draft,
                      tasks: draft.tasks.map((t, i) =>
                        i === index ? { ...t, kind: e.target.value as typeof task.kind } : t
                      ),
                    })
                  }
                >
                  <option value="SYNC">동기 실행</option>
                  <option value="MICROTASK">Microtask</option>
                  <option value="TIMER">Timer</option>
                </select>
              </label>
              <label>
                등록하는 작업
                <select
                  value={task.parent}
                  onChange={(e) =>
                    onChange({
                      ...draft,
                      tasks: draft.tasks.map((t, i) =>
                        i === index ? { ...t, parent: e.target.value } : t
                      ),
                    })
                  }
                >
                  <option value="-1">시작 작업</option>
                  {draft.tasks.map(
                    (t, i) =>
                      i !== index && (
                        <option key={i} value={i}>
                          {i + 1}. {t.label}
                        </option>
                      )
                  )}
                </select>
              </label>
              {task.parent !== "-1" && (
                <label>
                  같은 작업 안의 등록 순서 (1~16)
                  <input
                    value={task.order}
                    maxLength={2}
                    onChange={(e) =>
                      onChange({
                        ...draft,
                        tasks: draft.tasks.map((t, i) =>
                          i === index ? { ...t, order: e.target.value } : t
                        ),
                      })
                    }
                  />
                </label>
              )}
              {task.kind === "TIMER" && (
                <label>
                  대기 시간 (ms)
                  <input
                    value={task.delay}
                    maxLength={6}
                    onChange={(e) =>
                      onChange({
                        ...draft,
                        tasks: draft.tasks.map((t, i) =>
                          i === index ? { ...t, delay: e.target.value } : t
                        ),
                      })
                    }
                  />
                </label>
              )}
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...draft,
                    tasks: draft.tasks
                      .filter((_, i) => i !== index)
                      .map((t) => ({
                        ...t,
                        parent:
                          Number(t.parent) === index
                            ? "-1"
                            : String(
                                Number(t.parent) > index ? Number(t.parent) - 1 : Number(t.parent)
                              ),
                      })),
                  })
                }
              >
                작업 {index + 1} 삭제
              </button>
            </fieldset>
          ))}
          <button
            type="button"
            disabled={draft.tasks.length >= 16}
            onClick={() =>
              onChange({
                ...draft,
                tasks: [
                  ...draft.tasks,
                  {
                    order: String(draft.tasks.length + 1),
                    kind: "SYNC",
                    label: "작업" + (draft.tasks.length + 1),
                    delay: "0",
                    parent: "-1",
                  },
                ],
              })
            }
          >
            작업 추가
          </button>
          <small>
            실제 JavaScript 실행 없이 유한한 작업의 stack·microtask·timer 순서를 계산합니다.
          </small>
        </>
      )}
    </>
  );
}
