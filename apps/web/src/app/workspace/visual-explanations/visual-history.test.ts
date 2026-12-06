import { describe, it, expect } from "vitest";
import { visualHistoryReducer, type VisualHistory } from "./visual-history";
import { createBlankProject } from "./visual-project-types";

const initial = (): VisualHistory => ({ past: [], present: createBlankProject(), future: [] });
const duration = (value: number) => (draft: VisualHistory["present"]) => ({
  ...draft,
  scenes: draft.scenes.map((scene) => ({ ...scene, durationMillis: value })),
});
describe("private canvas undo history", () => {
  it("undoes one pointer gesture as one change and restores its final result on redo", () => {
    let state = visualHistoryReducer(initial(), { type: "edit", update: duration(1000), group: 1 });
    state = visualHistoryReducer(state, { type: "edit", update: duration(2000), group: 1 });
    state = visualHistoryReducer(state, { type: "edit", update: duration(3000), group: 1 });
    expect(state.past).toHaveLength(1);
    state = visualHistoryReducer(state, { type: "undo" });
    expect(state.present.scenes[0].durationMillis).toBe(8000);
    state = visualHistoryReducer(state, { type: "redo" });
    expect(state.present.scenes[0].durationMillis).toBe(3000);
  });
  it("clears redo after a different edit and preserves earlier scene references", () => {
    let state = visualHistoryReducer(initial(), { type: "edit", update: duration(1000) });
    state = visualHistoryReducer(state, { type: "undo" });
    state = visualHistoryReducer(state, { type: "edit", update: duration(4000) });
    expect(state.future).toEqual([]);
    expect(state.present.scenes[0].id).toBe("scene-1");
    expect(visualHistoryReducer(state, { type: "redo" })).toBe(state);
  });
  it("ignores no-op changes and bounds retained history", () => {
    let state = initial();
    expect(visualHistoryReducer(state, { type: "edit", update: state.present })).toBe(state);
    for (let n = 1; n <= 80; n++)
      state = visualHistoryReducer(state, { type: "edit", update: duration(n) });
    expect(state.past).toHaveLength(50);
    expect(state.present.scenes[0].durationMillis).toBe(80);
  });
});
