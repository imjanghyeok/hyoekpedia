"use client";
import { useState } from "react";
import type { VisualScene } from "./visual-project-types";
import { groupFor, moveGroup } from "./visual-groups";
export function GroupInspector({
  scene,
  disabled,
  selectedId,
  onSelect,
  onChange,
  nextId,
}: {
  scene: VisualScene;
  disabled: boolean;
  selectedId?: string;
  onSelect: (id: string | undefined) => void;
  onChange: (change: (scene: VisualScene) => VisualScene) => void;
  nextId: () => string;
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const groups = scene.groups ?? [];
  const active = groups.find((group) => group.id === selectedId);
  const available = scene.elements.filter((element) => !groupFor(scene, element.id));
  const members = chosen.filter((id) => available.some((element) => element.id === id));
  function update(change: Partial<NonNullable<typeof active>>) {
    if (!active || disabled) return;
    onChange((current) => ({
      ...current,
      groups: (current.groups ?? []).map((group) =>
        group.id === active.id ? { ...group, ...change } : group
      ),
    }));
  }
  return (
    <details>
      <summary>그룹 편집</summary>
      <label>
        선택 그룹
        <select
          disabled={disabled}
          value={active?.id ?? ""}
          onChange={(event) => onSelect(event.target.value || undefined)}
        >
          <option value="">선택하지 않음</option>
          {groups.map((group, index) => (
            <option key={group.id} value={group.id}>
              {group.label || `그룹 ${index + 1}`}
              {group.hidden ? " · 숨김" : ""}
            </option>
          ))}
        </select>
      </label>
      {active && (
        <>
          <label>
            그룹 이름
            <input
              maxLength={100}
              value={active.label ?? ""}
              disabled={disabled || active.locked}
              onChange={(event) => update({ label: event.target.value })}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={active.locked}
              disabled={disabled}
              onChange={(event) => update({ locked: event.target.checked })}
            />
            그룹 잠금
          </label>
          <label>
            <input
              type="checkbox"
              checked={active.hidden}
              disabled={disabled || active.locked}
              onChange={(event) => update({ hidden: event.target.checked })}
            />
            그룹 전체 숨김
          </label>
          <div aria-label="그룹 이동">
            {(
              [
                ["←", -20, 0, "그룹 왼쪽 이동"],
                ["→", 20, 0, "그룹 오른쪽 이동"],
                ["↑", 0, -20, "그룹 위 이동"],
                ["↓", 0, 20, "그룹 아래 이동"],
              ] as const
            ).map(([label, x, y, name]) => (
              <button
                type="button"
                key={name}
                aria-label={name}
                disabled={
                  disabled ||
                  active.locked ||
                  scene.elements.some((e) => active.elementIds.includes(e.id) && e.locked)
                }
                onClick={() => onChange((current) => moveGroup(current, active.id, x, y))}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={disabled || active.locked}
            onClick={() => {
              onChange((current) => ({
                ...current,
                groups: current.groups?.filter((group) => group.id !== active.id),
              }));
              onSelect(undefined);
            }}
          >
            그룹 해제
          </button>
        </>
      )}
      <fieldset disabled={disabled || groups.length >= 20}>
        <legend>새 그룹으로 묶기</legend>
        {available.map((element) => (
          <label key={element.id}>
            <input
              type="checkbox"
              checked={members.includes(element.id)}
              onChange={(event) =>
                setChosen((values) =>
                  event.target.checked
                    ? [...values, element.id]
                    : values.filter((id) => id !== element.id)
                )
              }
            />
            {element.content || "빈 도형"}
          </label>
        ))}
        <button
          type="button"
          disabled={!members.length || members.length > 100}
          onClick={() => {
            const id = nextId();
            onChange((current) => ({
              ...current,
              groups: [
                ...(current.groups ?? []),
                { id, label: "그룹", elementIds: members, locked: false, hidden: false },
              ],
            }));
            setChosen([]);
            onSelect(id);
          }}
        >
          선택한 요소 묶기
        </button>
      </fieldset>
      <p>
        테두리를 끌거나 이동 버튼으로 함께 옮깁니다. 잠긴 요소가 있으면 그룹 이동이 막힙니다. 제목을
        둘 공간이 부족하면 요소를 아래로 옮기거나 이름을 줄이세요.
      </p>
    </details>
  );
}
