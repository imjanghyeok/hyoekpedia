"use client";
import { useState } from "react";
import { chartNames, chartColumns, type ChartPlot, type ChartKind } from "./chart-types";
import styles from "./chart-explorer.module.css";
export type ChartSelection = Record<number, number[]>;
export function ChartTargets({
  plots,
  selection,
  onChange,
}: {
  plots: ChartPlot[];
  selection: ChartSelection;
  onChange: (plot: number, rows: number[]) => void;
}) {
  return (
    <div className={styles.targets}>
      {plots.flatMap((plot, p) =>
        plot.marks.map((mark, m) => {
          const selected = mark.rowIndexes.some((index) => selection[p]?.includes(index));
          return (
            <button
              key={`${p}:${m}`}
              type="button"
              aria-label={`그래프 값: ${plot.title} · ${mark.description}`}
              aria-pressed={selected}
              className={selected ? styles.selected : undefined}
              style={{
                left: `${(mark.x / 1080) * 100}%`,
                top: `${(mark.y / 1920) * 100}%`,
                width: `${(mark.width / 1080) * 100}%`,
                height: `${(mark.height / 1920) * 100}%`,
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onChange(p, selected ? [] : mark.rowIndexes)}
            />
          );
        })
      )}
    </div>
  );
}
export function ChartExplorer({
  plots,
  selection,
  onChange,
  interactive,
}: {
  plots: ChartPlot[];
  selection: ChartSelection;
  onChange: (plot: number, rows: number[]) => void;
  interactive: boolean;
}) {
  return (
    <div className={styles.explorer}>
      {plots.map((plot, index) => (
        <ChartPanel
          key={index}
          plot={plot}
          selected={selection[index] ?? []}
          onChange={(rows) => onChange(index, rows)}
          interactive={interactive}
        />
      ))}
    </div>
  );
}
function ChartPanel({
  plot,
  selected,
  onChange,
  interactive,
}: {
  plot: ChartPlot;
  selected: number[];
  onChange: (rows: number[]) => void;
  interactive: boolean;
}) {
  const [range, setRange] = useState<[number, number]>([1, plot.rows.length]);
  function selectRange(start: number, end: number) {
    const low = Math.max(
        1,
        Math.min(plot.rows.length, Math.round(Number.isFinite(start) ? start : 1))
      ),
      high = Math.max(
        low,
        Math.min(plot.rows.length, Math.round(Number.isFinite(end) ? end : plot.rows.length))
      );
    setRange([low, high]);
    onChange(Array.from({ length: high - low + 1 }, (_, i) => low + i - 1));
  }
  const visible = plot.rows
    .map((row, index) => ({ row, index }))
    .filter(({ index }) => index + 1 >= range[0] && index + 1 <= range[1]);
  return (
    <details className={styles.panel}>
      <summary>{plot.title} · 데이터와 계산</summary>
      <p>
        {chartNames[plot.kind as ChartKind]} ·{" "}
        {plot.dataOrigin === "MEASURED" ? "실측 데이터" : "설명용 예시"}
        {plot.unit ? ` · 단위: ${plot.unit}` : ""}
      </p>
      {plot.conditions && <p className={styles.conditions}>{plot.conditions}</p>}
      <p>
        값 열: {chartColumns[plot.kind as ChartKind]?.join(" → ")}. 표 번호는 원본 행 순서입니다.
        {(plot.kind === "NETWORK" || plot.kind === "SANKEY") &&
          " 그림의 노드 번호와 이름은 아래 계산 결과에서 확인할 수 있습니다."}
      </p>
      {interactive && (
        <fieldset>
          <legend>범위·비교</legend>
          <label>
            시작 행
            <input
              type="number"
              min={1}
              max={plot.rows.length}
              value={range[0]}
              onChange={(e) => selectRange(Number(e.target.value), range[1])}
            />
          </label>
          <label>
            끝 행
            <input
              type="number"
              min={range[0]}
              max={plot.rows.length}
              value={range[1]}
              onChange={(e) => selectRange(range[0], Number(e.target.value))}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setRange([1, plot.rows.length]);
              onChange([]);
            }}
          >
            선택 해제
          </button>
          <p>선택한 행이 그림에서 강조됩니다. 승인된 축과 통계는 유지합니다.</p>
        </fieldset>
      )}
      <div className={styles.table}>
        <table>
          <thead>
            <tr>
              {interactive && <th scope="col">비교</th>}
              <th scope="col">번호·이름</th>
              <th scope="col">시리즈·구간</th>
              <th scope="col">값</th>
              {(plot.kind === "SANKEY" || plot.kind === "NETWORK") && (
                <>
                  <th scope="col">보내는 노드</th>
                  <th scope="col">받는 노드</th>
                </>
              )}
              {(plot.kind === "FLAME" || plot.kind === "TREEMAP") && <th scope="col">부모</th>}
            </tr>
          </thead>
          <tbody>
            {visible.map(({ row, index }) => (
              <tr key={index} className={selected.includes(index) ? styles.chosen : undefined}>
                {interactive && (
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`비교: ${plot.title} · ${row.label}`}
                      checked={selected.includes(index)}
                      onChange={(e) =>
                        onChange(
                          e.target.checked
                            ? [...selected, index]
                            : selected.filter((item) => item !== index)
                        )
                      }
                    />
                  </td>
                )}
                <th scope="row">
                  {index + 1}. {row.label}
                </th>
                <td>{row.series || "—"}</td>
                <td>{row.values.join(", ")}</td>
                {(plot.kind === "SANKEY" || plot.kind === "NETWORK") && (
                  <>
                    <td>{row.source}</td>
                    <td>{row.target}</td>
                  </>
                )}
                {(plot.kind === "FLAME" || plot.kind === "TREEMAP") && <td>{row.parent || "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details>
        <summary>계산 방법·결과</summary>
        <p className={styles.conditions}>{plot.calculation.replace(/^data-chart-v1:?\s*/, "")}</p>
      </details>
      {interactive && selected.length > 0 && (
        <p role="status">
          선택한 행:{" "}
          {selected
            .map((index) => plot.rows[index]?.label)
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
    </details>
  );
}
