import { cloneEffect } from "../../../components/visual-motion/effect-types";
import type { VisualScene } from "./visual-project-types";

function identifiers(scene: VisualScene): string[] {
  return [
    scene.id,
    ...scene.elements.map((item) => item.id),
    ...scene.connections.map((item) => item.id),
    ...scene.animations.map((item) => item.id),
    ...(scene.graphics ?? []).map((item) => item.id),
    ...(scene.groups ?? []).map((item) => item.id),
    ...(scene.charts ?? []).map((item) => item.id),
    ...(scene.simulations ?? []).map((item) => item.id),
    ...(scene.effects ?? []).map((item) => item.id),
  ];
}

/** A new stage owns new identities, including references; historical stages stay immutable. */
export function duplicateScene(scene: VisualScene, projectScenes: VisualScene[]): VisualScene {
  const used = new Set(projectScenes.flatMap(identifiers));
  const replacements = new Map<string, string>();
  for (const old of identifiers(scene)) {
    let number = 1;
    while (used.has(`${old}-copy-${number}`)) number++;
    const id = `${old}-copy-${number}`;
    used.add(id);
    replacements.set(old, id);
  }
  const identity = (id: string) => replacements.get(id) ?? id;
  return {
    ...scene,
    id: identity(scene.id),
    elements: scene.elements.map((item) => ({ ...item, id: identity(item.id) })),
    connections: scene.connections.map((item) => ({
      ...item,
      id: identity(item.id),
      fromElementId: identity(item.fromElementId),
      toElementId: identity(item.toElementId),
    })),
    animations: scene.animations.map((item) => ({
      ...item,
      id: identity(item.id),
      targetId: identity(item.targetId),
    })),
    groups: scene.groups?.map((group) => ({
      ...group,
      id: identity(group.id),
      elementIds: group.elementIds.map(identity),
    })),
    charts: scene.charts?.map((chart) => ({
      ...chart,
      id: identity(chart.id),
      rows: chart.rows.map((row) => ({ ...row, values: row.values.slice() })),
    })),
    simulations: scene.simulations?.map((item) => ({
      ...item,
      id: identity(item.id),
      input: {
        ...item.input,
        values: item.input.values.slice(),
        edges: item.input.edges.map((edge) => ({ ...edge })),
        operations: item.input.operations?.map((operation) => ({ ...operation })),
        workload: item.input.workload
          ? {
              ...item.input.workload,
              weights: item.input.workload.weights.slice(),
              requests: item.input.workload.requests.map((r) => ({ ...r })),
            }
          : item.input.workload,
        kafka: item.input.kafka ? { ...item.input.kafka } : item.input.kafka,
        program: item.input.program
          ? { tasks: item.input.program.tasks.map((t) => ({ ...t, children: t.children.slice() })) }
          : item.input.program,
      },
    })),
    effects: scene.effects?.map((item) => cloneEffect(item, identity(item.id))),
    graphics: scene.graphics?.map((item) => ({
      ...item,
      id: identity(item.id),
      keyframes: item.keyframes.map((frame) => ({ ...frame })),
    })),
  };
}

export function moveScene(scenes: VisualScene[], id: string, direction: -1 | 1): VisualScene[] {
  const index = scenes.findIndex((item) => item.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= scenes.length) return scenes;
  const result = [...scenes];
  [result[index], result[target]] = [result[target], result[index]];
  return result;
}
