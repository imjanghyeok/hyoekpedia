import type { VisualElement, VisualGroup, VisualScene } from "./visual-project-types";
export function visibleElements(scene: VisualScene) {
  const hidden = new Set(
    (scene.groups ?? []).filter((group) => group.hidden).flatMap((group) => group.elementIds)
  );
  return scene.elements.filter((element) => !element.hidden && !hidden.has(element.id));
}
export function groupFor(scene: VisualScene, id: string) {
  return scene.groups?.find((group) => group.elementIds.includes(id));
}
export function elementLocked(scene: VisualScene, element: VisualElement) {
  return element.locked || !!groupFor(scene, element.id)?.locked;
}
export function groupBounds(scene: VisualScene, group: VisualGroup) {
  if (group.hidden) return null;
  const members = visibleElements(scene).filter((element) => group.elementIds.includes(element.id));
  if (!members.length) return null;
  const x = Math.max(0, Math.min(...members.map((e) => e.x)) - 24);
  const y = Math.max(0, Math.min(...members.map((e) => e.y)) - (group.label?.trim() ? 72 : 24));
  const right = Math.min(1080, Math.max(...members.map((e) => e.x + e.width)) + 24);
  const bottom = Math.min(1920, Math.max(...members.map((e) => e.y + e.height)) + 24);
  return { x, y, width: right - x, height: bottom - y };
}
export function relationshipBounds(points: { x1: number; y1: number; x2: number; y2: number }) {
  const { x1, y1, x2, y2 } = points;
  const horizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
  const width = horizontal ? Math.min(240, Math.floor(Math.hypot(x2 - x1, y2 - y1)) - 16) : 240;
  const x =
    Math.trunc((x1 + x2) / 2) + (horizontal ? -Math.trunc(width / 2) : y2 >= y1 ? 20 : -width - 20);
  const y = Math.trunc((y1 + y2) / 2) + (horizontal ? (x2 >= x1 ? -84 : 12) : -36);
  return {
    x: Math.max(0, Math.min(1080 - width, x)),
    y: Math.max(0, Math.min(1848, y)),
    width,
    height: 72,
  };
}
/** One bounded delta moves every member; immutable gesture origins prevent compounded drift. */
export function moveGroup(
  scene: VisualScene,
  id: string,
  dx: number,
  dy: number,
  origins?: Record<string, { x: number; y: number }>
): VisualScene {
  const group = scene.groups?.find((item) => item.id === id);
  if (!group || group.locked || !Number.isFinite(dx) || !Number.isFinite(dy)) return scene;
  const members = scene.elements.filter((element) => group.elementIds.includes(element.id));
  if (!members.length || members.some((element) => element.locked)) return scene;
  const positions = members.map((element) => ({ ...element, ...(origins?.[element.id] ?? {}) }));
  const x = Math.round(
    Math.max(
      -Math.min(...positions.map((e) => e.x)),
      Math.min(dx, 1080 - Math.max(...positions.map((e) => e.x + e.width)))
    )
  );
  const y = Math.round(
    Math.max(
      -Math.min(...positions.map((e) => e.y)),
      Math.min(dy, 1920 - Math.max(...positions.map((e) => e.y + e.height)))
    )
  );
  return {
    ...scene,
    elements: scene.elements.map((element) => {
      const origin = positions.find((e) => e.id === element.id);
      return origin ? { ...element, x: origin.x + x, y: origin.y + y } : element;
    }),
  };
}
export function groupsWithoutElement(scene: VisualScene, id: string) {
  return (scene.groups ?? [])
    .map((group) => ({ ...group, elementIds: group.elementIds.filter((member) => member !== id) }))
    .filter((group) => group.elementIds.length > 0);
}
