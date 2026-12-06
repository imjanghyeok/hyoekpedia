/* eslint-disable @next/next/no-img-element -- Tests the unoptimized approved SVG image contract. */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { clampPan, ZoomFigure } from "./zoom-figure";
import { StepSequence } from "./step-sequence";
it("bounds dragging at each zoom, including original size", () => {
  expect(clampPan(999, 400, 2)).toBe(200);
  expect(clampPan(-999, 400, 2)).toBe(-200);
  expect(clampPan(25, 400, 1)).toBe(0);
  expect(clampPan(75, 400, 2)).toBe(75);
});
it("keeps all reviewed images and text without inactive buttons in no-JS server output", () => {
  const html = renderToStaticMarkup(
    <StepSequence captions={["first", "second"]}>
      {[
        <ZoomFigure key="a">
          <img src="/approved-first.svg" alt="First" />
        </ZoomFigure>,
        <ZoomFigure key="b">
          <img src="/approved-second.svg" alt="Second" />
        </ZoomFigure>,
      ]}
    </StepSequence>
  );
  expect(html).toContain("/approved-first.svg");
  expect(html).toContain("/approved-second.svg");
  expect(html).not.toContain("<button");
  expect(html).not.toContain("hidden=");
});
