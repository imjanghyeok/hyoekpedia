import { describe, expect, it } from "vitest";

import {
  createStarterProject,
  createBlankProject,
  nextElementId,
  SCENE_HEIGHT,
  SCENE_WIDTH,
  visualProjectErrorMessage,
} from "./visual-project-types";

describe("Visual project editor payload", () => {
  it("starts manual authoring without an article-specific diagram", () => {
    expect(createBlankProject().scenes[0]).toMatchObject({
      elements: [],
      connections: [],
      animations: [],
      width: 1080,
      height: 1920,
    });
  });
  it("creates a private-editor-ready 1080 by 1920 semantic starter scene", () => {
    const project = createStarterProject();
    const scene = project.scenes[0];

    expect(project.schemaVersion).toBe(1);
    expect(scene).toMatchObject({ width: SCENE_WIDTH, height: SCENE_HEIGHT, durationMillis: 8000 });
    expect(scene.elements.map((element) => element.content)).toEqual([
      "Browser",
      "DNS Resolver",
      "Server",
      "DNS lookup and the first request",
    ]);
    expect(scene.connections).toEqual([
      { id: "browser-to-dns", fromElementId: "browser", toElementId: "dns" },
      { id: "dns-to-server", fromElementId: "dns", toElementId: "server" },
    ]);
  });

  it("allocates an unused identifier for each editable element type", () => {
    const scene = createStarterProject().scenes[0];

    expect(nextElementId(scene, "SEMANTIC_NODE")).toBe("node-1");
    expect(nextElementId(scene, "TEXT")).toBe("text-1");
    expect(nextElementId(scene, "SHAPE")).toBe("shape-1");
  });

  it("keeps stale-save recovery explicit instead of overwriting local state", () => {
    expect(visualProjectErrorMessage("STALE_PROJECT_REVISION")).toContain(
      "local edits are preserved"
    );
  });
});
