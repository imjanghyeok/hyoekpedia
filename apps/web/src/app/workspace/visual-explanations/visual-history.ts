import { useReducer, useRef, type SetStateAction } from "react";
import type { WorkspaceVisualProject } from "./visual-project-types";

export type VisualDraft = Pick<WorkspaceVisualProject, "schemaVersion" | "scenes">;
export type VisualHistory = {
  past: VisualDraft[];
  present: VisualDraft;
  future: VisualDraft[];
  group?: number;
};
type Action =
  | { type: "edit"; update: SetStateAction<VisualDraft>; group?: number }
  | { type: "undo" }
  | { type: "redo" };

export function visualHistoryReducer(state: VisualHistory, action: Action): VisualHistory {
  if (action.type === "undo") {
    const previous = state.past.at(-1);
    return previous
      ? {
          past: state.past.slice(0, -1),
          present: previous,
          future: [state.present, ...state.future],
        }
      : state;
  }
  if (action.type === "redo") {
    const next = state.future[0];
    return next
      ? {
          past: [...state.past, state.present].slice(-50),
          present: next,
          future: state.future.slice(1),
        }
      : state;
  }
  const next = typeof action.update === "function" ? action.update(state.present) : action.update;
  if (JSON.stringify(next) === JSON.stringify(state.present)) return state;
  const grouped = action.group !== undefined && action.group === state.group;
  return {
    past: grouped ? state.past : [...state.past, state.present].slice(-50),
    present: next,
    future: [],
    group: action.group,
  };
}

/** A pointer gesture is one undo step; drafts never leave React memory. */
export function useVisualHistory(initial: VisualDraft) {
  const [history, dispatch] = useReducer(visualHistoryReducer, {
    past: [],
    present: initial,
    future: [],
  });
  const group = useRef<number | undefined>(undefined);
  const sequence = useRef(0);
  return {
    payload: history.present,
    setPayload: (update: SetStateAction<VisualDraft>) =>
      dispatch({ type: "edit", update, group: group.current }),
    beginGesture: () => {
      group.current = ++sequence.current;
    },
    endGesture: () => {
      group.current = undefined;
    },
    undo: () => {
      group.current = undefined;
      dispatch({ type: "undo" });
    },
    redo: () => {
      group.current = undefined;
      dispatch({ type: "redo" });
    },
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
