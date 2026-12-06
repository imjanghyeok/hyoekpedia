import { SCENE_HEIGHT, SCENE_WIDTH, type VisualScene } from "./visual-project-types";
import { moveGroup } from "./visual-groups";

export type DragState = {
  elementId: string;
  startX: number;
  startY: number;
  x: number;
  y: number;
  width: number;
  height: number;
  mode: "move" | "resize";
  kind?: "graphic" | "group" | "chart" | "simulation" | "effect";
  origins?: Record<string, { x: number; y: number }>;
};

function clamp(value: number, lower: number, upper: number) {
  return Math.max(lower, Math.min(value, upper));
}

type SceneRectangle = { x: number; y: number; width: number; height: number };

function movedPosition(rectangle: SceneRectangle, drag: DragState, dx: number, dy: number) {
  return {
    x: Math.round(clamp(drag.x + dx, 0, SCENE_WIDTH - rectangle.width)),
    y: Math.round(clamp(drag.y + dy, 0, SCENE_HEIGHT - rectangle.height)),
  };
}

function resizedDimensions(
  rectangle: SceneRectangle,
  drag: DragState,
  dx: number,
  dy: number,
  minWidth: number,
  minHeight: number
) {
  return {
    width: Math.round(
      clamp(drag.width + (drag.x + dx) - drag.x, minWidth, SCENE_WIDTH - rectangle.x)
    ),
    height: Math.round(
      clamp(drag.height + (drag.y + dy) - drag.y, minHeight, SCENE_HEIGHT - rectangle.y)
    ),
  };
}

/** Scene-space deltas keep browser coordinates and React state outside geometry rules. */
export function applySceneDrag(
  scene: VisualScene,
  drag: DragState,
  dx: number,
  dy: number
): VisualScene {
  if (drag.kind === "group") {
    return moveGroup(scene, drag.elementId, dx, dy, drag.origins);
  }
  const items =
    drag.kind === "effect"
      ? scene.effects
      : drag.kind === "simulation"
        ? scene.simulations
        : drag.kind === "chart"
          ? scene.charts
          : drag.kind === "graphic"
            ? scene.graphics
            : scene.elements;
  if (!items?.some((item) => item.id === drag.elementId)) return scene;
  if (drag.kind === "effect") {
    return {
      ...scene,
      effects: (scene.effects ?? []).map((effect) => {
        if (effect.id !== drag.elementId || effect.locked) return effect;
        return {
          ...effect,
          ...(drag.mode === "resize"
            ? resizedDimensions(effect, drag, dx, dy, 480, 320)
            : movedPosition(effect, drag, dx, dy)),
        };
      }),
    };
  }
  if (drag.kind === "simulation") {
    return {
      ...scene,
      simulations: scene.simulations?.map((item) =>
        item.id !== drag.elementId || item.locked
          ? item
          : { ...item, ...movedPosition(item, drag, dx, dy) }
      ),
    };
  }
  if (drag.kind === "chart") {
    return {
      ...scene,
      charts: scene.charts?.map((chart) =>
        chart.id !== drag.elementId || chart.locked
          ? chart
          : { ...chart, ...movedPosition(chart, drag, dx, dy) }
      ),
    };
  }
  if (drag.kind === "graphic") {
    return {
      ...scene,
      graphics: (scene.graphics ?? []).map((graphic) => {
        if (graphic.id !== drag.elementId) return graphic;
        if (drag.mode !== "resize") {
          return { ...graphic, ...movedPosition(graphic, drag, dx, dy) };
        }
        const minWidth =
          graphic.kind === "LINE_CHART"
            ? 480
            : graphic.kind === "CONNECTOR"
              ? graphic.orientation === "VERTICAL"
                ? 160
                : 120
              : 240;
        const minHeight =
          ["LINE_CHART", "QUEUE"].includes(graphic.kind) ||
          (graphic.kind === "CONNECTOR" && graphic.orientation === "VERTICAL")
            ? 240
            : 160;
        return { ...graphic, ...resizedDimensions(graphic, drag, dx, dy, minWidth, minHeight) };
      }),
    };
  }
  return {
    ...scene,
    elements: scene.elements.map((element) => {
      if (element.id !== drag.elementId) return element;
      if (drag.mode !== "resize") {
        return { ...element, ...movedPosition(element, drag, dx, dy) };
      }
      const { width, height } = resizedDimensions(
        element,
        drag,
        dx,
        dy,
        Math.min(48, SCENE_WIDTH - element.x),
        Math.min(48, SCENE_HEIGHT - element.y)
      );
      const side = Math.min(width, height, SCENE_WIDTH - element.x, SCENE_HEIGHT - element.y);
      return {
        ...element,
        width: element.type === "CIRCLE" ? side : width,
        height: element.type === "CIRCLE" ? side : height,
      };
    }),
  };
}
