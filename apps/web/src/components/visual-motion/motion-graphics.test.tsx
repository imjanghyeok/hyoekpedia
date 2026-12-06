import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  graphicFrame,
  graphicNumber,
  graphicProblem,
  MotionGraphicView,
  type MotionGraphic,
} from "./motion-graphics";
const queue: MotionGraphic = {
  kind: "QUEUE",
  x: 80,
  y: 200,
  width: 920,
  height: 300,
  label: "전송 대기",
  unit: "개",
  color: "CYAN",
  maxValue: 400,
  keyframes: [
    { timeMillis: 0, value: 0, text: "생산" },
    { timeMillis: 5000, value: 400, text: "회복" },
    { timeMillis: 45000, value: 0, text: "완료" },
  ],
};
describe("explanation graphics", () => {
  it("seeks deterministically through growth, recovery and the held final frame", () => {
    expect(graphicFrame(queue, 2500)).toEqual({ value: 200, text: "생산" });
    expect(graphicFrame(queue, 5000)).toEqual({ value: 400, text: "회복" });
    expect(graphicFrame(queue, 25000).value).toBe(200);
    expect(graphicFrame(queue, 45000)).toEqual({ value: 0, text: "완료" });
    expect(graphicFrame(queue, 90000).value).toBe(0);
    expect(graphicFrame(queue, 0).value).toBe(0);
  });
  it("formats fractional values consistently and rejects unsafe queue timing or clipped chart bounds", () => {
    expect(graphicNumber(0.5)).toBe("0.5");
    expect(graphicNumber(1.15)).toBe("1.2");
    expect(graphicProblem({ ...queue, kind: "LINE_CHART", width: 240 }, 45000)).toContain("480");
    expect(
      graphicProblem(
        {
          ...queue,
          keyframes: [
            { timeMillis: 0, value: 0, text: "" },
            { timeMillis: 50, value: 400, text: "" },
          ],
        },
        45000
      )
    ).toContain("500ms");
    expect(graphicFrame({ ...queue, interpolation: "STEP" }, 4999).value).toBe(0);
  });
  it("holds state labels and state values rather than inventing intermediate states", () => {
    expect(graphicFrame({ ...queue, kind: "STATE" }, 4999)).toEqual({ value: 0, text: "생산" });
    expect(graphicFrame({ ...queue, kind: "STATE" }, 5000)).toEqual({ value: 400, text: "회복" });
  });
  it("bounds queue marks independently of the numeric count and escapes labels", () => {
    const huge = {
      ...queue,
      maxValue: 1000000,
      label: "<script> & 대기",
      keyframes: [{ timeMillis: 0, value: 1000000, text: "" }],
    };
    const markup = renderToStaticMarkup(
      <svg>
        <MotionGraphicView graphic={huge} time={0} duration={45000} />
      </svg>
    );
    expect((markup.match(/<rect/g) ?? []).length).toBe(41);
    expect(markup).not.toContain("<script>");
    expect(markup).toContain("&lt;script&gt;");
    expect(markup).toContain("1000000");
  });
  it("rejects counters whose later values cannot fit and holds connection state", () => {
    const counter = {
      ...queue,
      kind: "COUNTER" as const,
      width: 240,
      height: 160,
      label: "값",
      unit: "abcdefghijklmnop",
      maxValue: 1000000,
      keyframes: [
        { timeMillis: 0, value: 0, text: "" },
        { timeMillis: 1000, value: 1000000, text: "" },
      ],
    };
    expect(graphicProblem(counter, 1000)).toContain("값과 단위");
    const connection = {
      ...queue,
      kind: "CONNECTOR" as const,
      label: "참조",
      unit: "",
      orientation: "VERTICAL" as const,
      width: 160,
      height: 320,
      maxValue: 1,
      keyframes: [
        { timeMillis: 0, value: 1, text: "" },
        { timeMillis: 8000, value: 0, text: "" },
      ],
    };
    expect(graphicProblem(connection, 16000)).toBeNull();
    expect(graphicFrame(connection, 7999).value).toBe(1);
    expect(graphicFrame(connection, 8000).value).toBe(0);
    for (const time of [0, 8000]) {
      const markup = renderToStaticMarkup(
        <svg>
          <MotionGraphicView graphic={connection} time={time} duration={16000} />
        </svg>
      );
      expect(markup).toContain('data-testid="connector-mask"');
      expect(markup.indexOf('fill="#0b1220"')).toBeLessThan(markup.indexOf("<line"));
    }
    expect(graphicProblem({ ...connection, width: 120 }, 16000)).toContain("160");
  });

  it("shows bounded stack cells and holds the top item until push or pop", () => {
    const stack: MotionGraphic = {
      ...queue,
      kind: "STACK",
      width: 400,
      height: 340,
      label: "STACK",
      unit: "",
      maxValue: 2,
      keyframes: [
        { timeMillis: 0, value: 1, text: "(" },
        { timeMillis: 4000, value: 2, text: "[\n(" },
        { timeMillis: 8000, value: 0, text: "" },
      ],
    };
    expect(graphicProblem(stack, 16000)).toBeNull();
    expect(graphicFrame(stack, 3999).value).toBe(1);
    expect(graphicFrame(stack, 4000).value).toBe(2);
    const svg = renderToStaticMarkup(
      <svg>
        <MotionGraphicView graphic={stack} time={4000} duration={16000} />
      </svg>
    );
    expect((svg.match(/<rect/g) ?? []).length).toBe(3);
    expect(svg).toContain("[");
    expect(
      graphicProblem({ ...stack, keyframes: [{ timeMillis: 0, value: 2, text: "(" }] }, 16000)
    ).toContain("개수");
    expect(graphicProblem({ ...stack, maxValue: 21 }, 16000)).toContain("최대20");
    expect(
      graphicProblem(
        {
          ...stack,
          keyframes: [
            { timeMillis: 0, value: 0, text: "" },
            { timeMillis: NaN, value: 0, text: "" },
          ],
        },
        16000
      )
    ).toContain("오름차순");
  });
});
