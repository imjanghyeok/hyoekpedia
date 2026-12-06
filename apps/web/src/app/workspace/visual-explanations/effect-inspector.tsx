"use client";
import { PlaygroundRunner } from "../../../components/visual-motion/playground-runner";
import { useEffect, useId, useState } from "react";
import {
  effectNames,
  effectStarter,
  cloneEffect,
  type VisualEffect,
  type EffectKind,
  type EffectColor,
  type EffectShape,
} from "../../../components/visual-motion/effect-types";
import {
  effectNumberFields,
  effectValue,
  changeEffect,
  effectProblem,
  parseEffectNumber,
} from "../../../components/visual-motion/effect-input";
import styles from "./visual-explanations.module.css";
type Raw = { base: number; text: string };
export function EffectInspector({
  items,
  allItems,
  selectedId,
  onSelect,
  onChange,
  onAdd,
  onRemove,
  nextId,
  duration,
  disabled,
  onValidity,
  drive,
  onDriveChange,
  drawPath,
  onDrawPathChange,
}: {
  items: VisualEffect[];
  allItems: { effect: VisualEffect; duration: number }[];
  selectedId?: string;
  onSelect: (id: string | undefined) => void;
  onChange: (effect: VisualEffect) => void;
  onAdd: (effect: VisualEffect) => void;
  onRemove: (id: string) => void;
  nextId: () => string;
  duration: number;
  disabled: boolean;
  onValidity: (invalid: boolean) => void;
  drive: "TIMELINE" | "SCROLL";
  onDriveChange: (drive: "TIMELINE" | "SCROLL") => void;
  drawPath: boolean;
  onDrawPathChange: (enabled: boolean) => void;
}) {
  const [kind, setKind] = useState<EffectKind>("PATH_DRAW"),
    [raw, setRaw] = useState<Record<string, Raw>>({}),
    [index, setIndex] = useState(0),
    [state, setState] = useState<"before" | "after">("before");
  const lineId = useId();
  const active = items.find((e) => e.id === selectedId);
  const invalid = allItems.some(
    ({ effect, duration }) =>
      !!effectProblem(effect, duration) ||
      effectNumberFields(effect, duration).some((field) => {
        const entry = raw[effect.id + "|" + field.path];
        return (
          entry?.base === effectValue(effect, field.path) &&
          parseEffectNumber(entry.text, field) === null
        );
      })
  );
  useEffect(() => {
    onValidity(invalid);
    return () => onValidity(false);
  }, [invalid, onValidity]);
  const editable = !!active && !active.locked && !disabled;
  const patch = (path: string, value: unknown) => {
    if (active) onChange(changeEffect(active, path, value));
  };
  const number = (path: string) => {
    if (!active) return null;
    const field = effectNumberFields(active, duration).find((f) => f.path === path);
    if (!field) return null;
    const base = effectValue(active, path) as number,
      key = active.id + "|" + path,
      entry = raw[key],
      value = entry?.base === base ? entry.text : String(base),
      bad = parseEffectNumber(value, field) === null;
    const fieldId = `${lineId}-${encodeURIComponent(active.id)}-${path}`;
    return (
      <div key={path}>
        <label htmlFor={fieldId}>
          {field.label}
          <input
            id={fieldId}
            aria-describedby={bad ? `${fieldId}-error` : undefined}
            value={value}
            maxLength={24}
            inputMode="decimal"
            disabled={!editable}
            aria-invalid={bad}
            onChange={(e) => {
              const parsed = parseEffectNumber(e.target.value, field);
              setRaw((current) => ({
                ...current,
                [key]: { base: parsed ?? base, text: e.target.value },
              }));
              if (parsed !== null) {
                let next = changeEffect(active, path, parsed);
                const sphere = /^space\.objects\.(\d+)\.width$/.exec(path);
                if (sphere && active.space?.objects[Number(sphere[1])].shape === "SPHERE") {
                  next = changeEffect(next, path.replace(/width$/, "height"), parsed);
                  next = changeEffect(next, path.replace(/width$/, "depth"), parsed);
                }
                onChange(next);
              }
            }}
          />
        </label>
        {bad && (
          <small id={`${fieldId}-error`} role="alert">
            입력 범위를 확인하세요.
          </small>
        )}
      </div>
    );
  };
  const text = (path: string, label: string, max = 12) =>
    active && (
      <label>
        {label}
        <input
          value={String(effectValue(active, path))}
          maxLength={max}
          disabled={!editable}
          onChange={(e) => patch(path, e.target.value)}
        />
      </label>
    );
  const select = (path: string, label: string, options: [string, string][]) =>
    active && (
      <label>
        {label}
        <select
          value={String(effectValue(active, path))}
          disabled={!editable}
          onChange={(e) => patch(path, e.target.value)}
        >
          {options.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
    );
  const color = (path: string) =>
    select(
      path,
      "색상",
      (["CYAN", "GOLD", "PURPLE", "GREEN"] as EffectColor[]).map((c) => [
        c,
        { CYAN: "하늘색", GOLD: "금색", PURPLE: "보라", GREEN: "초록" }[c],
      ])
    );
  const shape = (path: string, label = "도형") =>
    select(
      path,
      label,
      (["RECT", "CIRCLE", "TRIANGLE", "DIAMOND"] as EffectShape[]).map((s) => [
        s,
        { RECT: "사각형", CIRCLE: "원", TRIANGLE: "삼각형", DIAMOND: "마름모" }[s],
      ])
    );
  const point = (path: string) => (
    <div>
      {number(path + ".x")}
      {number(path + ".y")}
    </div>
  );
  function choose(count: number, labels: string[]) {
    const selected = Math.min(index, Math.max(0, count - 1));
    return {
      selected,
      field: (
        <label>
          편집할 항목
          <select value={selected} onChange={(e) => setIndex(Number(e.target.value))}>
            {labels.map((label, i) => (
              <option key={i} value={i}>
                {i + 1}. {label}
              </option>
            ))}
          </select>
        </label>
      ),
    };
  }
  return (
    <section className={styles.chartPanel} aria-label="효과와 3D 편집">
      <h2>효과 · 3D</h2>
      <label>
        그래픽 종류
        <select
          value={kind}
          disabled={disabled}
          onChange={(e) => setKind(e.target.value as EffectKind)}
        >
          {Object.entries(effectNames).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={disabled || items.length >= 6 || duration > 60000}
        onClick={() => {
          const item = effectStarter(kind, nextId(), duration);
          onAdd(item);
          onSelect(item.id);
        }}
      >
        그래픽 추가
      </button>
      <label>
        편집할 그래픽
        <select
          value={active?.id ?? ""}
          disabled={disabled}
          onChange={(e) => onSelect(e.target.value || undefined)}
        >
          <option value="">선택하지 않음</option>
          {items.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title}
              {e.hidden ? " · 숨김" : ""}
            </option>
          ))}
        </select>
      </label>
      <label>
        장면 재생 방식
        <select
          disabled={disabled}
          value={drive}
          onChange={(e) => onDriveChange(e.target.value as "TIMELINE" | "SCROLL")}
        >
          <option value="TIMELINE">시간선으로 재생</option>
          <option value="SCROLL">스크롤에 맞춰 재생</option>
        </select>
      </label>
      {drive === "SCROLL" && (
        <p>
          여러 장면을 모두 스크롤 재생으로 선택하면, 넓은 화면에서 공개 설명 옆에 그림이 고정됩니다.
          검토할 때 각 장면의 설명을 작성하세요.
        </p>
      )}
      {active && (
        <>
          {text("title", "그래픽 제목", 80)}
          {active.playground && (
            <div>
              <label htmlFor={lineId + "-playground"}>실험할 JavaScript 코드</label>
              <textarea
                id={lineId + "-playground"}
                value={active.playground.source}
                maxLength={4096}
                spellCheck={false}
                disabled={!editable}
                onChange={(e) => patch("playground.source", e.target.value)}
              />
              <PlaygroundRunner
                source={active.playground.source}
                title={active.title}
                interactive={editable}
                editable={false}
                showSource={false}
              />
            </div>
          )}
          {active.path &&
            (() => {
              const selected = choose(
                active.path.points.length,
                active.path.points.map(() => "선 점")
              );
              return (
                <>
                  <p>캔버스의 선 점을 드래그하거나 방향키로 옮기세요.</p>
                  <label>
                    <input
                      type="checkbox"
                      checked={drawPath}
                      disabled={!editable}
                      onChange={(e) => onDrawPathChange(e.target.checked)}
                    />
                    캔버스 클릭으로 점 추가
                  </label>
                  {selected.field}
                  {point("path.points." + selected.selected)}
                  {color("path.color")}
                  <button
                    type="button"
                    disabled={!editable || active.path.points.length >= 32}
                    onClick={() =>
                      patch("path.points", [...active.path!.points, { x: 0.5, y: 0.5 }])
                    }
                  >
                    점 추가
                  </button>
                  <button
                    type="button"
                    disabled={!editable || active.path.points.length <= 2}
                    onClick={() =>
                      patch(
                        "path.points",
                        active.path!.points.filter((_, i) => i !== selected.selected)
                      )
                    }
                  >
                    선택한 점 삭제
                  </button>
                </>
              );
            })()}
          {active.morph && (
            <>
              {shape("morph.from", "시작 도형")}
              {shape("morph.to", "종료 도형")}
              {color("morph.color")}
            </>
          )}
          {(active.particles || active.typography) &&
            (() => {
              const key = active.particles ? "particles" : "typography",
                list = active[key]!.items,
                selected = choose(
                  list.length,
                  list.map((item, i) => ("text" in item ? item.text : "입자 " + (i + 1)))
                ),
                base = key + ".items." + selected.selected,
                max = key === "particles" ? 32 : 6;
              return (
                <>
                  {selected.field}
                  {key === "typography" && text(base + ".text", "움직일 문구")}
                  <fieldset>
                    <legend>출발</legend>
                    {point(base + ".from")}
                  </fieldset>
                  <fieldset>
                    <legend>도착</legend>
                    {point(base + ".to")}
                  </fieldset>
                  {number(base + ".start")}
                  {number(base + ".end")}
                  {color(base + ".color")}
                  <button
                    type="button"
                    disabled={!editable || list.length >= max}
                    onClick={() =>
                      patch(key + ".items", [...list, structuredClone(list[selected.selected])])
                    }
                  >
                    항목 추가
                  </button>
                  <button
                    type="button"
                    disabled={!editable || list.length <= 1}
                    onClick={() =>
                      patch(
                        key + ".items",
                        list.filter((_, i) => i !== selected.selected)
                      )
                    }
                  >
                    선택한 항목 삭제
                  </button>
                </>
              );
            })()}
          {active.lines && (
            <>
              <label htmlFor={lineId}>
                {active.kind === "TERMINAL" ? "터미널 표시 줄" : "강조할 코드 줄"}
              </label>
              <textarea
                id={lineId}
                rows={8}
                value={active.lines.text.join("\n")}
                maxLength={1500}
                disabled={!editable}
                onChange={(e) => patch("lines.text", e.target.value.split("\n"))}
              />
              <small>16줄 이내의 표시 문구입니다. 여기서는 코드를 실행하지 않습니다.</small>
            </>
          )}
          {active.compare &&
            (() => {
              const list = active.compare[state],
                selected = choose(
                  list.length,
                  list.map((m) => m.label)
                ),
                base = "compare." + state + "." + selected.selected;
              return (
                <>
                  <label>
                    편집할 상태
                    <select
                      value={state}
                      onChange={(e) => setState(e.target.value as typeof state)}
                    >
                      <option value="before">변경 전</option>
                      <option value="after">변경 후</option>
                    </select>
                  </label>
                  {selected.field}
                  {text(base + ".label", "도형 이름")}
                  {shape(base + ".shape")}
                  {color(base + ".color")}
                  {point(base + ".position")}
                  {number(base + ".width")}
                  {number(base + ".height")}
                  <button
                    type="button"
                    disabled={!editable || list.length >= 16}
                    onClick={() =>
                      patch("compare." + state, [...list, structuredClone(list[selected.selected])])
                    }
                  >
                    도형 추가
                  </button>
                  <button
                    type="button"
                    disabled={!editable || list.length <= 1}
                    onClick={() =>
                      patch(
                        "compare." + state,
                        list.filter((_, i) => i !== selected.selected)
                      )
                    }
                  >
                    선택한 도형 삭제
                  </button>
                </>
              );
            })()}
          {active.space &&
            (() => {
              const selected = choose(
                  active.space.objects.length,
                  active.space.objects.map((o) => o.label)
                ),
                base = "space.objects." + selected.selected,
                solid = active.space.objects[selected.selected];
              return (
                <>
                  {select("space.mode", "3D 표현", [
                    ["ROTATE", "시점 회전"],
                    ["EXPLODE", "구조 분해"],
                    ["ISOMETRIC", "등각 투영"],
                  ])}
                  {selected.field}
                  {text(base + ".label", "객체 이름")}
                  <label>
                    객체 모양
                    <select
                      value={solid.shape}
                      disabled={!editable}
                      onChange={(e) => {
                        let next = changeEffect(active, base + ".shape", e.target.value);
                        if (e.target.value === "SPHERE") {
                          next = changeEffect(next, base + ".height", solid.width);
                          next = changeEffect(next, base + ".depth", solid.width);
                        }
                        onChange(next);
                      }}
                    >
                      <option value="BOX">상자</option>
                      <option value="SPHERE">구</option>
                    </select>
                  </label>
                  {color(base + ".color")}
                  <fieldset>
                    <legend>3D 위치</legend>
                    {["x", "y", "z"].map((axis) => number(base + ".position." + axis))}
                  </fieldset>
                  <fieldset>
                    <legend>분리 방향</legend>
                    {["x", "y", "z"].map((axis) => number(base + ".separation." + axis))}
                  </fieldset>
                  <fieldset>
                    <legend>객체 크기</legend>
                    {(solid.shape === "SPHERE" ? ["width"] : ["width", "height", "depth"]).map(
                      (axis) => number(base + "." + axis)
                    )}
                  </fieldset>
                  <button
                    type="button"
                    disabled={!editable || active.space.objects.length >= 16}
                    onClick={() =>
                      patch("space.objects", [
                        ...active.space!.objects,
                        { ...structuredClone(solid), label: "새 객체" },
                      ])
                    }
                  >
                    객체 추가
                  </button>
                  <button
                    type="button"
                    disabled={!editable || active.space.objects.length <= 1}
                    onClick={() =>
                      patch(
                        "space.objects",
                        active.space!.objects.filter((_, i) => i !== selected.selected)
                      )
                    }
                  >
                    선택한 객체 삭제
                  </button>
                  <details>
                    <summary>카메라 시작 · 종료</summary>
                    {(["from", "to"] as const).map((key) => (
                      <fieldset key={key}>
                        <legend>{key === "from" ? "시작 시점" : "종료 시점"}</legend>
                        {["yaw", "pitch", "zoom"].map((axis) =>
                          number("space." + key + "." + axis)
                        )}
                      </fieldset>
                    ))}
                  </details>
                  <p>
                    독자는 마우스나 터치로 회전하고 확대할 수 있습니다. 좌표는 객체의 중심이며
                    상자는 가로·세로·깊이, 구는 세 크기를 같게 맞춥니다.
                  </p>
                </>
              );
            })()}
          {!active.playground && (
            <details>
              <summary>재생 시점</summary>
              {select("interpolation", "시점 사이 변화", [
                ["LINEAR", "부드럽게"],
                ["STEP", "그대로 유지"],
              ])}
              {active.keyframes.map((_, i) => (
                <fieldset key={i}>
                  <legend>시점 {i + 1}</legend>
                  {number("keyframes." + i + ".timeMillis")}
                  {number("keyframes." + i + ".progress")}
                  <button
                    type="button"
                    disabled={!editable || i === 0 || active.keyframes.length <= 1}
                    onClick={() =>
                      patch(
                        "keyframes",
                        active.keyframes.filter((_, index) => index !== i)
                      )
                    }
                  >
                    시점 삭제
                  </button>
                </fieldset>
              ))}
              <button
                type="button"
                disabled={!editable || active.keyframes.length >= 20}
                onClick={() => {
                  let slot = -1,
                    gap = 1;
                  for (let i = 1; i < active.keyframes.length; i++) {
                    const d = active.keyframes[i].timeMillis - active.keyframes[i - 1].timeMillis;
                    if (d > gap) {
                      slot = i;
                      gap = d;
                    }
                  }
                  if (slot < 0) return;
                  const a = active.keyframes[slot - 1],
                    b = active.keyframes[slot],
                    next = active.keyframes.slice();
                  next.splice(slot, 0, {
                    timeMillis: Math.floor((a.timeMillis + b.timeMillis) / 2),
                    progress: (a.progress + b.progress) / 2,
                  });
                  patch("keyframes", next);
                }}
              >
                중간 시점 추가
              </button>
            </details>
          )}
          <details>
            <summary>위치 · 크기 · 깊이</summary>
            {["x", "y", "width", "height", "parallax"].map(number)}
          </details>
          <label>
            <input
              type="checkbox"
              checked={active.locked}
              disabled={disabled}
              onChange={(e) => onChange({ ...active, locked: e.target.checked })}
            />
            잠금
          </label>
          <label>
            <input
              type="checkbox"
              checked={active.hidden}
              disabled={disabled}
              onChange={(e) => onChange({ ...active, hidden: e.target.checked })}
            />
            숨김
          </label>
          <button
            type="button"
            disabled={disabled || items.length >= 6}
            onClick={() => {
              const copy = cloneEffect(active, nextId());
              onAdd(copy);
              onSelect(copy.id);
            }}
          >
            그래픽 복제
          </button>
          <button
            type="button"
            disabled={!editable}
            onClick={() => {
              onRemove(active.id);
              onSelect(undefined);
            }}
          >
            그래픽 삭제
          </button>
          {effectProblem(active, duration) && <p role="alert">{effectProblem(active, duration)}</p>}
        </>
      )}
      {invalid && <p role="alert">미완성 입력이 있습니다. 입력은 유지되며 저장하지 않습니다.</p>}
    </section>
  );
}
