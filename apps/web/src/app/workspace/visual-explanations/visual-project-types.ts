import type { VisualSimulation } from "../../../components/visual-motion/simulation-types";
import type { VisualChart } from "../../../components/visual-motion/chart-types";
import type { MotionGraphic } from "../../../components/visual-motion/motion-graphics";
export type VisualElementType =
  | "TEXT"
  | "HEADLINE"
  | "ANNOTATION"
  | "SHAPE"
  | "BAND"
  | "CIRCLE"
  | "DECISION"
  | "SEMANTIC_NODE"
  | "BROWSER"
  | "SERVER"
  | "DATABASE"
  | "COOKIE";

export type VisualElement = {
  id: string;
  type: VisualElementType;
  content: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  layer: number;
  locked: boolean;
  hidden: boolean;
  explanation?: string | null;
};

export type VisualConnection = {
  id: string;
  fromElementId: string;
  toElementId: string;
  label?: string | null;
};

export type VisualAnimation = {
  id: string;
  targetType: "ELEMENT" | "CONNECTION";
  targetId: string;
  property: "OPACITY" | "POSITION" | "SCALE" | "CONNECTION_PROGRESS" | "HIGHLIGHT";
  startMillis: number;
  durationMillis: number;
  motionVersion?: 0 | 1;
  easing?: "LINEAR" | "EASE_IN_OUT";
  direction?: "FORWARD" | "REVERSE";
  repeatCount?: number;
  color?: "CYAN" | "GOLD" | "PURPLE" | "GREEN";
  size?: number;
};

export type VisualGraphic = MotionGraphic & { id: string; hidden: boolean };

export type VisualGroup = {
  id: string;
  label: string | null;
  elementIds: string[];
  locked: boolean;
  hidden: boolean;
};

export type VisualScene = {
  effects?: import("../../../components/visual-motion/effect-types").VisualEffect[];
  playbackDrive?: "TIMELINE" | "SCROLL";
  id: string;
  width: number;
  height: number;
  durationMillis: number;
  elements: VisualElement[];
  connections: VisualConnection[];
  animations: VisualAnimation[];
  graphics?: VisualGraphic[];
  groups?: VisualGroup[];
  charts?: VisualChart[];
  simulations?: VisualSimulation[];
};

export type WorkspaceVisualProject = {
  id: string;
  schemaVersion: number;
  lifecycle: "DRAFT";
  visibility: "PRIVATE";
  currentRevisionNumber: number;
  createdAt: string;
  updatedAt: string;
  scenes: VisualScene[];
};

export type WorkspaceVisualProjectSummary = Omit<WorkspaceVisualProject, "scenes">;

export type PageResponse<T> = {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type WorkspaceError = { code?: string; correlationId?: string };

export const SCENE_WIDTH = 1080;
export const SCENE_HEIGHT = 1920;

/** Blank manual authoring does not select a teaching scenario for the owner. */
export function createBlankProject(): Pick<WorkspaceVisualProject, "schemaVersion" | "scenes"> {
  return {
    schemaVersion: 1,
    scenes: [
      {
        id: "scene-1",
        width: SCENE_WIDTH,
        height: SCENE_HEIGHT,
        durationMillis: 8000,
        elements: [],
        connections: [],
        animations: [],
      },
    ],
  };
}

export function createStarterProject(): Pick<WorkspaceVisualProject, "schemaVersion" | "scenes"> {
  return {
    schemaVersion: 1,
    scenes: [
      {
        id: "scene-browser-request",
        width: SCENE_WIDTH,
        height: SCENE_HEIGHT,
        durationMillis: 8000,
        elements: [
          {
            id: "browser",
            type: "SEMANTIC_NODE",
            content: "Browser",
            x: 80,
            y: 270,
            width: 230,
            height: 120,
            layer: 1,
            locked: false,
            hidden: false,
          },
          {
            id: "dns",
            type: "SEMANTIC_NODE",
            content: "DNS Resolver",
            x: 425,
            y: 270,
            width: 230,
            height: 120,
            layer: 2,
            locked: false,
            hidden: false,
          },
          {
            id: "server",
            type: "SEMANTIC_NODE",
            content: "Server",
            x: 770,
            y: 270,
            width: 230,
            height: 120,
            layer: 3,
            locked: false,
            hidden: false,
          },
          {
            id: "caption",
            type: "TEXT",
            content: "DNS lookup and the first request",
            x: 80,
            y: 110,
            width: 760,
            height: 70,
            layer: 0,
            locked: false,
            hidden: false,
          },
        ],
        connections: [
          { id: "browser-to-dns", fromElementId: "browser", toElementId: "dns" },
          { id: "dns-to-server", fromElementId: "dns", toElementId: "server" },
        ],
        animations: [],
      },
    ],
  };
}

export function visualProjectErrorMessage(code: string): string {
  switch (code) {
    case "STALE_PROJECT_REVISION":
      return "This project changed after you opened it. Your local edits are preserved; reload the server copy before saving again.";
    case "INVALID_STRUCTURE":
    case "INVALID_IDENTIFIER":
    case "DUPLICATE_IDENTIFIER":
    case "INVALID_DIMENSIONS":
    case "INVALID_TIMING":
    case "DANGLING_REFERENCE":
      return "Check scene dimensions, element bounds, identifiers, connections, and duration before saving.";
    default:
      return "The project could not be saved. Your local edits are still here.";
  }
}

export async function workspaceErrorCode(response: Response): Promise<string> {
  try {
    return ((await response.json()) as WorkspaceError).code ?? "REQUEST_FAILED";
  } catch {
    return "REQUEST_FAILED";
  }
}

export function nextElementId(scene: VisualScene, type: VisualElementType): string {
  const prefix = type === "TEXT" ? "text" : type === "SHAPE" ? "shape" : "node";
  let index = 1;
  while (scene.elements.some((element) => element.id === `${prefix}-${index}`)) index += 1;
  return `${prefix}-${index}`;
}
