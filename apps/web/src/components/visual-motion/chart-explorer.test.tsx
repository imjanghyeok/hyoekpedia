import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ChartExplorer, ChartTargets } from "./chart-explorer";
import { chartStarter, type ChartPlot } from "./chart-types";
function plot(): ChartPlot {
  const { id: _id, locked: _locked, hidden: _hidden, ...chart } = chartStarter("BAR", "PRIVATE_ID");
  void _id;
  void _locked;
  void _hidden;
  return {
    ...chart,
    title: "승인한 그래프",
    conditions: "<script>설명</script>",
    calculation: "data-chart-v1: 승인한 계산",
    marks: [{ x: 80, y: 300, width: 220, height: 140, rowIndexes: [0], description: "A: 2" }],
  };
}
it("renders approved numeric tables and inert conditions with no dead controls in no-JS mode", () => {
  const html = renderToStaticMarkup(
    <ChartExplorer plots={[plot()]} selection={{}} onChange={() => {}} interactive={false} />
  );
  expect(html).toContain("<table>");
  expect(html).toContain("&lt;script&gt;설명&lt;/script&gt;");
  expect(html).toContain("승인한 계산");
  expect(html).not.toContain("<script>");
  expect(html).not.toContain("<input");
  expect(html).not.toContain("<button");
  expect(html).not.toContain("PRIVATE_ID");
});
it("positions selected reader marks from approved coordinates only", () => {
  const html = renderToStaticMarkup(
    <ChartTargets plots={[plot()]} selection={{ 0: [0] }} onChange={() => {}} />
  );
  expect(html).toContain('aria-pressed="true"');
  expect(html).toContain("left:7.4074074074074066%");
  expect(html).not.toContain("PRIVATE_ID");
});
