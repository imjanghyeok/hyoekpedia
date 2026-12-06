"use client";
import { useEffect, useState } from "react";
import {
  chartNames,
  chartColumns,
  parseChartNumbers,
  type VisualChart,
  type ChartKind,
  type ChartRow,
} from "../../../components/visual-motion/chart-types";
import styles from "./visual-explanations.module.css";
type RowDrafts = Record<number, { base: string; text: string }>;
function validValues(kind: ChartKind, text: string) {
  const values = parseChartNumbers(text);
  const expected = kind === "BOX" || kind === "VIOLIN" ? -1 : chartColumns[kind].length;
  return values && (expected === -1 ? values.length >= 2 : values.length === expected)
    ? values
    : null;
}
export function ChartInspector({
  charts,
  allCharts,
  selectedId,
  onSelect,
  onChange,
  onAdd,
  nextId,
  disabled,
  onValidity,
  beginGesture,
  endGesture,
}: {
  charts: VisualChart[];
  allCharts: VisualChart[];
  selectedId?: string;
  onSelect: (id: string | undefined) => void;
  onChange: (id: string, change: Partial<VisualChart>) => void;
  onAdd: (kind: ChartKind, id: string) => void;
  nextId: () => string;
  disabled: boolean;
  onValidity: (invalid: boolean) => void;
  beginGesture: () => void;
  endGesture: () => void;
}) {
  const [kind, setKind] = useState<ChartKind>("BAR");
  const active = charts.find((chart) => chart.id === selectedId);
  const [draftsByChart, setDraftsByChart] = useState<Record<string, RowDrafts>>({});
  const invalid = allCharts.some((chart) =>
    chart.rows.some((row, index) => {
      const draft = draftsByChart[chart.id]?.[index];
      return !validValues(
        chart.kind,
        draft?.base === JSON.stringify(row.values) ? draft.text : row.values.join(", ")
      );
    })
  );
  useEffect(() => {
    onValidity(invalid);
    return () => onValidity(false);
  }, [invalid, onValidity]);
  return (
    <section className={styles.chartPanel} aria-label="데이터 그래프 편집">
      <h2>데이터 그래프</h2>
      <label>
        그래프 종류
        <select
          value={kind}
          disabled={disabled}
          onChange={(e) => setKind(e.target.value as ChartKind)}
        >
          {Object.entries(chartNames).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={disabled || charts.length >= 6}
        onClick={() => onAdd(kind, nextId())}
      >
        데이터 그래프 추가
      </button>
      <label>
        편집할 그래프
        <select
          value={active?.id ?? ""}
          disabled={disabled}
          onChange={(e) => onSelect(e.target.value || undefined)}
        >
          <option value="">선택하지 않음</option>
          {charts.map((chart) => (
            <option key={chart.id} value={chart.id}>
              {chart.title}
              {chart.hidden ? " · 숨김" : ""}
            </option>
          ))}
        </select>
      </label>
      {active ? (
        <ChartFields
          key={active.id}
          chart={active}
          disabled={disabled}
          onChange={(change) => onChange(active.id, change)}
          drafts={draftsByChart[active.id] ?? {}}
          setDrafts={(change) =>
            setDraftsByChart((current) => ({
              ...current,
              [active.id]: change(current[active.id] ?? {}),
            }))
          }
          beginGesture={beginGesture}
          endGesture={endGesture}
        />
      ) : (
        <p>
          종류를 선택해 그래프를 추가한 뒤 표의 이름과 값을 바꾸세요. 예시 값으로 시작하며, 실측으로
          표시하려면 조건과 원본을 확인하세요.
        </p>
      )}
    </section>
  );
}
function ChartFields({
  chart,
  disabled,
  onChange,
  drafts,
  setDrafts,
  beginGesture,
  endGesture,
}: {
  chart: VisualChart;
  disabled: boolean;
  onChange: (change: Partial<VisualChart>) => void;
  drafts: RowDrafts;
  setDrafts: (change: (current: RowDrafts) => RowDrafts) => void;
  beginGesture: () => void;
  endGesture: () => void;
}) {
  const editable = !disabled && !chart.locked;
  const textAt = (row: ChartRow, index: number) =>
    drafts[index]?.base === JSON.stringify(row.values) ? drafts[index].text : row.values.join(", ");
  const valid = (text: string) => validValues(chart.kind, text);
  function updateRow(index: number, change: Partial<ChartRow>) {
    onChange({ rows: chart.rows.map((row, i) => (i === index ? { ...row, ...change } : row)) });
  }
  return (
    <>
      <p>
        {chartNames[chart.kind]} · 값 열: {chartColumns[chart.kind].join(" → ")}
      </p>
      <label>
        그래프 제목
        <input
          maxLength={80}
          value={chart.title}
          disabled={!editable}
          onFocus={beginGesture}
          onBlur={endGesture}
          onChange={(e) => onChange({ title: e.target.value })}
        />
      </label>
      <details>
        <summary>축·단위·측정 조건</summary>
        <div className={styles.chartFields}>
          {(["xLabel", "yLabel", "unit", "conditions"] as const).map((field) => (
            <label key={field}>
              {
                {
                  title: "그래프 제목",
                  xLabel: "가로축 이름",
                  yLabel: "세로축 이름",
                  unit: "단위",
                  conditions: "측정 조건·전제",
                }[field]
              }
              <input
                maxLength={field === "conditions" ? 500 : 40}
                value={chart[field] ?? ""}
                disabled={!editable}
                onFocus={beginGesture}
                onBlur={endGesture}
                onChange={(e) => onChange({ [field]: e.target.value || null })}
              />
            </label>
          ))}
        </div>
      </details>
      <label>
        데이터 구분
        <select
          value={chart.dataOrigin}
          disabled={!editable}
          onChange={(e) => onChange({ dataOrigin: e.target.value as VisualChart["dataOrigin"] })}
        >
          <option value="ILLUSTRATIVE">설명용 예시</option>
          <option value="MEASURED">직접 측정한 데이터</option>
        </select>
      </label>
      <label className={styles.checkbox}>
        <input
          type="checkbox"
          checked={chart.locked}
          disabled={disabled}
          onChange={(e) => onChange({ locked: e.target.checked })}
        />
        그래프 잠금
      </label>
      <label className={styles.checkbox}>
        <input
          type="checkbox"
          checked={chart.hidden}
          disabled={!editable}
          onChange={(e) => onChange({ hidden: e.target.checked })}
        />
        그래프 숨김
      </label>
      <details>
        <summary>그래프 위치·크기</summary>
        {(["x", "y", "width", "height"] as const).map((field) => (
          <label key={field}>
            {{ x: "가로 위치", y: "세로 위치", width: "너비", height: "높이" }[field]}
            <input
              type="number"
              value={chart[field]}
              disabled={!editable}
              onChange={(e) => onChange({ [field]: Number(e.target.value) })}
            />
          </label>
        ))}
      </details>
      <fieldset disabled={!editable}>
        <legend>데이터 표</legend>
        <p>
          각 행은 이름과 값입니다. 값은 위 열 순서대로 쉼표로 나누고, 표본은 실제 값을 모두
          적습니다. 행 이름은 서로 달라야 합니다.
        </p>
        {chart.rows.map((row, index) => (
          <details key={index} open={index === 0}>
            <summary>
              {index + 1}. {row.label || "이름 없는 행"}
            </summary>
            <label>
              행 {index + 1} 이름
              <input
                value={row.label}
                maxLength={60}
                onFocus={beginGesture}
                onBlur={endGesture}
                onChange={(e) => updateRow(index, { label: e.target.value })}
              />
            </label>
            <label>
              행 {index + 1} 시리즈·구간
              <input
                value={row.series ?? ""}
                maxLength={60}
                onFocus={beginGesture}
                onBlur={endGesture}
                onChange={(e) => updateRow(index, { series: e.target.value || null })}
              />
            </label>
            {(chart.kind === "SANKEY" || chart.kind === "NETWORK") &&
              (["source", "target"] as const).map((field) => (
                <label key={field}>
                  행 {index + 1} {field === "source" ? "보내는 노드" : "받는 노드"}
                  <input
                    value={row[field] ?? ""}
                    maxLength={60}
                    onFocus={beginGesture}
                    onBlur={endGesture}
                    onChange={(e) => updateRow(index, { [field]: e.target.value || null })}
                  />
                </label>
              ))}
            {(chart.kind === "TREEMAP" || chart.kind === "FLAME") && (
              <label>
                행 {index + 1} 부모 이름
                <input
                  value={row.parent ?? ""}
                  maxLength={60}
                  onFocus={beginGesture}
                  onBlur={endGesture}
                  onChange={(e) => updateRow(index, { parent: e.target.value || null })}
                />
              </label>
            )}
            <label>
              행 {index + 1} 값
              <input
                value={textAt(row, index)}
                maxLength={2000}
                aria-invalid={!valid(textAt(row, index))}
                onFocus={beginGesture}
                onChange={(e) => {
                  const values = valid(e.target.value);
                  setDrafts((current) => ({
                    ...current,
                    [index]: { base: JSON.stringify(values ?? row.values), text: e.target.value },
                  }));
                  if (values) updateRow(index, { values });
                }}
                onBlur={() => {
                  endGesture();
                  const values = valid(textAt(row, index));
                  if (values) {
                    updateRow(index, { values });
                    setDrafts((current) => {
                      const next = { ...current };
                      delete next[index];
                      return next;
                    });
                  }
                }}
              />
            </label>
            {!valid(textAt(row, index)) && (
              <p role="alert">
                숫자와 값 열 개수를 확인하세요. 입력 중인 문구는 유지되며 저장을 막습니다.
              </p>
            )}
            <button
              type="button"
              disabled={chart.rows.length <= 1}
              onClick={() => {
                onChange({ rows: chart.rows.filter((_, i) => i !== index) });
                setDrafts((current) =>
                  Object.fromEntries(
                    Object.entries(current)
                      .filter(([key]) => Number(key) !== index)
                      .map(([key, value]) => [
                        Number(key) > index ? Number(key) - 1 : Number(key),
                        value,
                      ])
                  )
                );
              }}
            >
              행 {index + 1} 삭제
            </button>
          </details>
        ))}
        <button
          type="button"
          disabled={chart.rows.length >= 100}
          onClick={() => {
            let number = chart.rows.length + 1;
            while (chart.rows.some((row) => row.label === `행 ${number}`)) number++;
            onChange({
              rows: [
                ...chart.rows,
                {
                  label: `행 ${number}`,
                  series: null,
                  source: null,
                  target: null,
                  parent: null,
                  values: chart.rows.at(-1)!.values.slice(),
                },
              ],
            });
          }}
        >
          데이터 행 추가
        </button>
      </fieldset>
      <p>
        표와 그래프는 공개 검토에서 함께 확인합니다. 예시의 사실성과 단위는 자동 검증되지 않습니다.
      </p>
    </>
  );
}
