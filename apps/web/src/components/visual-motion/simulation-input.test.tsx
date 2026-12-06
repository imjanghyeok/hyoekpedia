import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  simulationNames,
  simulationStarter,
  type SimulationKind,
  type ReviewedSimulation,
} from "./simulation-types";
import { simulationDraft, parseSimulationDraft } from "./simulation-input";
import { SimulationExplorer } from "./simulation-explorer";
import { duplicateScene } from "../../app/workspace/visual-explanations/scene-sequence";
import { createBlankProject } from "../../app/workspace/visual-explanations/visual-project-types";
it("parses every starter, empty inputs, duplicate values and rejects incomplete or unsafe inputs", () => {
  for (const kind of Object.keys(simulationNames) as SimulationKind[]) {
    const item = simulationStarter(kind, "PRIVATE_ID");
    expect(parseSimulationDraft(kind, simulationDraft(item.input))).toEqual(item.input);
  }
  const sort = simulationDraft(simulationStarter("SORT", "id").input);
  expect(parseSimulationDraft("SORT", { ...sort, values: "" })?.values).toEqual([]);
  for (const values of [
    "-",
    "1,,2",
    "1,",
    "1.5",
    "Infinity",
    "1000001",
    Array(17).fill(1).join(","),
  ])
    expect(parseSimulationDraft("SORT", { ...sort, values })).toBeNull();
  const binary = simulationDraft(simulationStarter("BINARY_SEARCH", "id").input);
  expect(parseSimulationDraft("BINARY_SEARCH", { ...binary, values: "2,1" })).toBeNull();
  const graph = simulationDraft(simulationStarter("DIJKSTRA", "id").input);
  for (const edges of ["0,0,1", "0,1,-1", "0,4,1", "0,1,1\n0,1,2", "0,1,", "0,1,NaN"])
    expect(parseSimulationDraft("DIJKSTRA", { ...graph, edges })).toBeNull();
  expect(parseSimulationDraft("DIJKSTRA", { ...graph, edges: "0,1,0" })?.edges[0].weight).toBe(0);
  const ring = simulationDraft(simulationStarter("CONSISTENT_HASHING", "id").input);
  expect(parseSimulationDraft("CONSISTENT_HASHING", { ...ring, capacity: "8" })).toBeNull();
  expect(
    parseSimulationDraft("CONSISTENT_HASHING", { ...ring, mode: "REMOVE", target: "0" })?.target
  ).toBe(0);
});
it("duplicates simulation identities and input storage without mutating the original", () => {
  const scene = createBlankProject().scenes[0];
  scene.simulations = [simulationStarter("BFS", "PRIVATE_ID")];
  const copy = duplicateScene(scene, [scene]);
  expect(copy.simulations![0].id).not.toBe("PRIVATE_ID");
  copy.simulations![0].input.edges[0].weight = 9;
  expect(scene.simulations[0].input.edges[0].weight).toBe(2);
});
it("no-JS readers retain approved steps and input without dead controls or executable author strings", () => {
  const simulation: ReviewedSimulation = {
    x: 40,
    y: 160,
    width: 1000,
    height: 640,
    title: "정렬",
    conditions: "<script>조건</script>",
    trace: {
      version: "simulation-v1",
      kind: "SORT",
      assumptions: "안정적 삽입 정렬",
      pseudocode: ["<script>code</script>"],
      input: simulationStarter("SORT", "id").input,
      frames: [{ action: "완료", explanation: "정렬 결과", codeLine: 0, cells: [], links: [] }],
      outcome: {
        values: [-1, 2, 2, 4],
        metrics: { comparisons: 4 },
        assignments: [],
        foundIndex: null,
      },
    },
  };
  const html = renderToStaticMarkup(
    <SimulationExplorer items={[simulation]} interactive={false} onChange={() => {}} />
  );
  expect(html).toContain("정렬 결과");
  expect(html).toContain("안정적 삽입 정렬");
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain("<script>");
  expect(html).not.toContain("<button");
  expect(html).not.toContain("<input");
  expect(html).not.toContain("PRIVATE_ID");
});

it("tree drafts enforce typed operations and live cardinality while preserving full ordered work", () => {
  const item = simulationStarter("BPLUS_TREE", "tree");
  const draft = simulationDraft(item.input);
  expect(
    parseSimulationDraft("BPLUS_TREE", {
      ...draft,
      operations: "INSERT 2\nINSERT 2\nSELECT 2\nDELETE 2",
    })?.operations
  ).toEqual([
    { action: "INSERT", key: 2 },
    { action: "INSERT", key: 2 },
    { action: "SELECT", key: 2 },
    { action: "DELETE", key: 2 },
  ]);
  for (const operations of [
    "INSERT",
    "UPDATE 1",
    "INSERT 1.5",
    "INSERT 1; fetch()",
    "SELECT Infinity",
    Array(33).fill("SELECT 1").join("\n"),
    Array.from({ length: 17 }, (_, i) => "INSERT " + i).join("\n"),
  ])
    expect(parseSimulationDraft("BPLUS_TREE", { ...draft, operations })).toBeNull();
  const scene = createBlankProject().scenes[0];
  scene.simulations = [item];
  const copy = duplicateScene(scene, [scene]);
  copy.simulations![0].input.operations![0].key = 9;
  expect(item.input.operations![0].key).toBe(1);
});

it("system inputs preserve request order, bound weights and reject cyclic task registration", () => {
  const lb = simulationDraft(simulationStarter("LOAD_BALANCER", "lb").input);
  expect(
    parseSimulationDraft("LOAD_BALANCER", {
      ...lb,
      system: { ...lb.system!, requests: "20, 1\n0, 100" },
    })?.workload?.requests
  ).toEqual([
    { arrivalMillis: 20, durationMillis: 1 },
    { arrivalMillis: 0, durationMillis: 100 },
  ]);
  for (const requests of [
    "1.5, 2",
    "0, 0",
    "0, 60001",
    "0, 1\ninvalid",
    Array(17).fill("0, 1").join("\n"),
  ])
    expect(
      parseSimulationDraft("LOAD_BALANCER", { ...lb, system: { ...lb.system!, requests } })
    ).toBeNull();
  for (const weights of ["1,2", "1,,2,3", "0,1,1", "11,1,1"])
    expect(
      parseSimulationDraft("LOAD_BALANCER", {
        ...lb,
        system: { ...lb.system!, policy: "WEIGHTED_RR", weights },
      })
    ).toBeNull();
  const kafka = simulationDraft(simulationStarter("KAFKA", "k").input);
  expect(
    parseSimulationDraft("KAFKA", { ...kafka, system: { ...kafka.system!, partitions: "17" } })
  ).toBeNull();
  const event = simulationDraft(simulationStarter("EVENT_LOOP", "e").input);
  const tasks = event.system!.tasks.map((t) => ({ ...t }));
  tasks[0].parent = "1";
  expect(
    parseSimulationDraft("EVENT_LOOP", { ...event, system: { ...event.system!, tasks } })
  ).toBeNull();
  tasks[0].parent = "-1";
  tasks[1].label = "<script>";
  expect(
    parseSimulationDraft("EVENT_LOOP", { ...event, system: { ...event.system!, tasks } })
  ).toBeNull();
  const scene = createBlankProject().scenes[0];
  scene.simulations = ["LOAD_BALANCER", "KAFKA", "EVENT_LOOP"].map((kind) =>
    simulationStarter(kind as SimulationKind, kind)
  );
  const copy = duplicateScene(scene, [scene]);
  copy.simulations![0].input.workload!.requests[0].durationMillis = 2;
  copy.simulations![1].input.kafka!.partitionCount = 1;
  copy.simulations![2].input.program!.tasks[0].children.push(3);
  expect(scene.simulations[0].input.workload!.requests[0].durationMillis).toBe(100);
  expect(scene.simulations[1].input.kafka!.partitionCount).toBe(8);
  expect(scene.simulations[2].input.program!.tasks[0].children).toEqual([1, 2]);
});

it("preserves explicit sibling registration order across form reload", () => {
  const item = simulationStarter("EVENT_LOOP", "ordered");
  item.input.program!.tasks[0].children = [2, 1];
  expect(parseSimulationDraft("EVENT_LOOP", simulationDraft(item.input))).toEqual(item.input);
});
