import { expect, it } from "vitest";
import { chartNames, chartStarter, parseChartNumbers, type ChartKind } from "./chart-types";
import { duplicateScene } from "../../app/workspace/visual-explanations/scene-sequence";
import { createBlankProject } from "../../app/workspace/visual-explanations/visual-project-types";
it.each(Object.keys(chartNames) as ChartKind[])(
  "%s owns a bounded editable table with explicit illustrative origin",
  (kind) => {
    const chart = chartStarter(kind, "id");
    expect(chart.rows.length).toBeGreaterThan(0);
    expect(chart.dataOrigin).toBe("ILLUSTRATIVE");
    expect(chart.x + chart.width).toBeLessThanOrEqual(1080);
    expect(chart.y + chart.height).toBeLessThanOrEqual(1920);
    expect(new Set(chart.rows.map((row) => row.label)).size).toBe(chart.rows.length);
  }
);
it("retains signed decimal and scientific numbers and rejects incomplete or malformed cells", () => {
  expect(parseChartNumbers("-2, +3.5, 1e3")).toEqual([-2, 3.5, 1000]);
  for (const text of ["", "1,", "1,,2", "NaN", "Infinity", "0x10", "1e", "1e10"])
    expect(parseChartNumbers(text)).toBeNull();
});
it("duplicates charts independently and preserves data, hidden and locks", () => {
  const scene = createBlankProject().scenes[0];
  const chart = chartStarter("BOX", "chart");
  chart.hidden = true;
  chart.locked = true;
  scene.charts = [chart];
  const copy = duplicateScene(scene, [scene]);
  expect(copy.charts![0].id).not.toBe(chart.id);
  expect(copy.charts![0].hidden).toBe(true);
  expect(copy.charts![0].locked).toBe(true);
  copy.charts![0].rows[0].values[0] = 999;
  expect(chart.rows[0].values[0]).toBe(1);
});
