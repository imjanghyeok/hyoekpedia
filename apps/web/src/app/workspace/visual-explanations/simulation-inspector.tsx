"use client";
import { useEffect, useState } from "react";
import {
  simulationNames,
  type SimulationKind,
  type VisualSimulation,
} from "../../../components/visual-motion/simulation-types";
import {
  simulationDraft,
  parseSimulationDraft,
  SimulationInputFields,
  type SimulationDraft,
} from "../../../components/visual-motion/simulation-input";
import styles from "./visual-explanations.module.css";
type DraftState = { base: string; text: SimulationDraft };
export function SimulationInspector({
  items,
  allItems,
  selectedId,
  onSelect,
  onChange,
  onAdd,
  nextId,
  disabled,
  onValidity,
}: {
  items: VisualSimulation[];
  allItems: VisualSimulation[];
  selectedId?: string;
  onSelect: (id: string | undefined) => void;
  onChange: (id: string, change: Partial<VisualSimulation>) => void;
  onAdd: (kind: SimulationKind, id: string) => void;
  nextId: () => string;
  disabled: boolean;
  onValidity: (invalid: boolean) => void;
}) {
  const [kind, setKind] = useState<SimulationKind>("SORT"),
    [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const active = items.find((item) => item.id === selectedId);
  const draftAt = (item: VisualSimulation) =>
    drafts[item.id]?.base === JSON.stringify(item.input)
      ? drafts[item.id].text
      : simulationDraft(item.input);
  const invalid = allItems.some((item) => !parseSimulationDraft(item.kind, draftAt(item)));
  useEffect(() => {
    onValidity(invalid);
    return () => onValidity(false);
  }, [invalid, onValidity]);
  const editable = !!active && !disabled && !active.locked;
  return (
    <section className={styles.chartPanel} aria-label="알고리즘 실험 편집">
      <h2>알고리즘 실험</h2>
      <label>
        알고리즘 종류
        <select
          value={kind}
          disabled={disabled}
          onChange={(event) => setKind(event.target.value as SimulationKind)}
        >
          {Object.entries(simulationNames).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={disabled || items.length >= 2}
        onClick={() => onAdd(kind, nextId())}
      >
        알고리즘 추가
      </button>
      <label>
        편집할 알고리즘
        <select
          value={active?.id ?? ""}
          disabled={disabled}
          onChange={(event) => onSelect(event.target.value || undefined)}
        >
          <option value="">선택하지 않음</option>
          {items.map((item) => (
            <option value={item.id} key={item.id}>
              {item.title}
              {item.hidden ? " · 숨김" : ""}
            </option>
          ))}
        </select>
      </label>
      {active ? (
        <>
          <label>
            알고리즘 제목
            <input
              value={active.title}
              maxLength={80}
              disabled={!editable}
              onChange={(event) => onChange(active.id, { title: event.target.value })}
            />
          </label>
          <SimulationInputFields
            kind={active.kind}
            draft={draftAt(active)}
            disabled={!editable}
            onChange={(text) => {
              const input = parseSimulationDraft(active.kind, text);
              setDrafts((current) => ({
                ...current,
                [active.id]: { base: JSON.stringify(input ?? active.input), text },
              }));
              if (input) onChange(active.id, { input });
            }}
          />
          <details>
            <summary>전제·위치·크기</summary>
            <label>
              글에서 설명하는 조건
              <input
                value={active.conditions ?? ""}
                maxLength={500}
                disabled={!editable}
                onChange={(event) =>
                  onChange(active.id, { conditions: event.target.value || null })
                }
              />
            </label>
            {(["x", "y", "width", "height"] as const).map((field) => (
              <label key={field}>
                {{ x: "가로 위치", y: "세로 위치", width: "너비", height: "높이" }[field]}
                <input
                  type="number"
                  value={active[field]}
                  disabled={!editable}
                  onChange={(event) => onChange(active.id, { [field]: Number(event.target.value) })}
                />
              </label>
            ))}
          </details>
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={active.locked}
              disabled={disabled}
              onChange={(event) => onChange(active.id, { locked: event.target.checked })}
            />
            알고리즘 잠금
          </label>
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={active.hidden}
              disabled={!editable}
              onChange={(event) => onChange(active.id, { hidden: event.target.checked })}
            />
            알고리즘 숨김
          </label>
        </>
      ) : (
        <p>알고리즘을 추가하고 입력을 바꾸면 실제 계산 결과가 그림으로 나타납니다.</p>
      )}
    </section>
  );
}
