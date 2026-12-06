"use client";
import { SimulationInspector } from "./simulation-inspector";
import { SimulationLayer } from "./simulation-layer";
import { simulationStarter } from "../../../components/visual-motion/simulation-types";
import { ChartInspector } from "./chart-inspector";
import { ChartLayer } from "./chart-layer";
import { chartStarter } from "../../../components/visual-motion/chart-types";

import Link from "next/link";
import { MotionPlayer } from "../../../components/visual-motion/motion-player";
import { GraphicInspector } from "./graphic-inspector";
import { backlogGraphicPreset } from "./graphic-presets";
import {
  graphicReferenceMillis,
  MotionGraphicView,
} from "../../../components/visual-motion/motion-graphics";
import { MotionInspector } from "./motion-inspector";
import { sceneMotion } from "./scene-motion";
import { useMemo, useState, useSyncExternalStore } from "react";
import { useVisualHistory } from "./visual-history";
import { applySceneDrag, type DragState } from "./scene-drag";
import { VisualTools, elementNames } from "./visual-tools";
import { useRouter } from "next/navigation";

import type { OwnerSession } from "../session-state";
import {
  createBlankProject,
  SCENE_HEIGHT,
  SCENE_WIDTH,
  type VisualElement,
  type VisualElementType,
  type VisualScene,
  type WorkspaceVisualProject,
  visualProjectErrorMessage,
  workspaceErrorCode,
} from "./visual-project-types";
import { useVisualNavigationGuard } from "./use-visual-navigation-guard";
import { VisualPublication } from "./visual-publication";
import { diagramKinds, diagramPreset, type DiagramKind } from "./diagram-presets";
import { duplicateScene, moveScene } from "./scene-sequence";
import { GroupLayers, RelationshipLayers } from "./diagram-layers";
import { GroupInspector } from "./group-inspector";
import {
  visibleElements,
  groupFor,
  elementLocked,
  groupBounds,
  moveGroup,
  groupsWithoutElement,
} from "./visual-groups";
import { cookieSessionPreset } from "./infographic-presets";
import {
  isTechnicalSymbol,
  TechnicalSymbol,
  technicalSymbols,
  VisualLabel,
} from "./technical-symbols";
import { SavedSceneExport } from "./saved-scene-export";
import { EffectInspector } from "./effect-inspector";
import { EffectLayer } from "./effect-layer";
import { type VisualEffect } from "../../../components/visual-motion/effect-types";
import styles from "./visual-explanations.module.css";

const subscribeToHydration = () => () => {};

type ProjectPayload = Pick<WorkspaceVisualProject, "schemaVersion" | "scenes">;

function fingerprint(payload: ProjectPayload): string {
  return JSON.stringify(payload);
}

function clamp(value: number, lower: number, upper: number): number {
  return Math.max(lower, Math.min(value, upper));
}

function replaceScene(
  payload: ProjectPayload,
  sceneId: string,
  transform: (scene: VisualScene) => VisualScene
): ProjectPayload {
  return {
    ...payload,
    scenes: payload.scenes.map((scene) => (scene.id === sceneId ? transform(scene) : scene)),
  };
}

function replaceElement(
  payload: ProjectPayload,
  sceneId: string,
  elementId: string,
  transform: (element: VisualElement) => VisualElement
): ProjectPayload {
  return replaceScene(payload, sceneId, (scene) => ({
    ...scene,
    elements: scene.elements.map((element) =>
      element.id === elementId ? transform(element) : element
    ),
  }));
}

function projectIdentifiers(draft: ProjectPayload) {
  return new Set(
    draft.scenes.flatMap((scene) => [
      scene.id,
      ...scene.elements.map((element) => element.id),
      ...scene.connections.map((edge) => edge.id),
      ...scene.animations.map((animation) => animation.id),
      ...(scene.graphics ?? []).map((graphic) => graphic.id),
      ...(scene.groups ?? []).map((group) => group.id),
      ...(scene.charts ?? []).map((chart) => chart.id),
      ...(scene.simulations ?? []).map((item) => item.id),
      ...(scene.effects ?? []).map((effect) => effect.id),
    ])
  );
}

function defaultElement(
  type: VisualElementType,
  scene: VisualScene,
  draft: ProjectPayload
): VisualElement {
  let index = 1;
  const identifiers = projectIdentifiers(draft);
  while (identifiers.has(`${scene.id}-object-${index}`)) index++;
  const id = `${scene.id}-object-${index}`;
  const layer = Math.max(0, ...scene.elements.map((element) => element.layer)) + 1;
  return {
    id,
    type,
    content: isTechnicalSymbol(type)
      ? technicalSymbols[type].label
      : type === "CIRCLE"
        ? "객체"
        : type === "DECISION"
          ? "조건"
          : type === "SEMANTIC_NODE"
            ? "텍스트"
            : type === "HEADLINE"
              ? "핵심 메시지"
              : type === "ANNOTATION"
                ? "설명·조건"
                : type === "TEXT"
                  ? "텍스트"
                  : null,
    x: 100 + (scene.elements.length % 3) * 280,
    y: 180 + (scene.elements.length % 4) * 160,
    width: type === "TEXT" ? 420 : 220,
    height:
      type === "CIRCLE"
        ? 220
        : type === "HEADLINE"
          ? 150
          : type === "ANNOTATION"
            ? 100
            : type === "TEXT"
              ? 64
              : isTechnicalSymbol(type)
                ? 260
                : 120,
    layer,
    locked: false,
    hidden: false,
  };
}

export function VisualProjectEditor({
  owner,
  project,
}: {
  owner: OwnerSession;
  project?: WorkspaceVisualProject;
}) {
  const router = useRouter();
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false
  );
  const [session, setSession] = useState(owner);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [publicationDirty, setPublicationDirty] = useState(false);
  const [savedProject, setSavedProject] = useState(project);
  const {
    payload,
    setPayload,
    beginGesture,
    endGesture,
    undo: undoHistory,
    redo: redoHistory,
    canUndo,
    canRedo,
  } = useVisualHistory(project ?? createBlankProject());
  const [baseline, setBaseline] = useState(() => fingerprint(project ?? createBlankProject()));
  const [activeSceneId, setActiveSceneId] = useState(
    () => (project ?? createBlankProject()).scenes[0].id
  );
  const [selectedElementId, rawSelectedElementId] = useState<string | undefined>(
    () => (project ?? createBlankProject()).scenes[0].elements[0]?.id
  );
  const [diagramKind, setDiagramKind] = useState<DiagramKind>("architecture");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [stale, setStale] = useState(false);
  const [connectionFrom, setConnectionFrom] = useState("");
  const [connectionTo, setConnectionTo] = useState("");
  const [drag, setDrag] = useState<DragState>();
  const [panel, setPanel] = useState<
    "properties" | "motion" | "graphics" | "simulation" | "effects"
  >("properties");
  const [connectMode, setConnectMode] = useState(false);
  const [connectSource, setConnectSource] = useState<string>();
  const [selectedConnectionId, rawSelectedConnectionId] = useState<string>();
  const [inlineId, setInlineId] = useState<string>();
  const [fullCanvas, setFullCanvas] = useState(false);
  const [selectedGraphicId, rawSelectedGraphicId] = useState<string>();
  const [selectedGroupId, rawSelectedGroupId] = useState<string>();
  const [selectedChartId, rawSelectedChartId] = useState<string>();
  const [chartDraftInvalid, setChartDraftInvalid] = useState(false);
  const [selectedSimulationId, rawSelectedSimulationId] = useState<string>();
  const [simulationDraftInvalid, setSimulationDraftInvalid] = useState(false);
  const [selectedEffectId, setSelectedEffectId] = useState<string>();
  const [effectInputInvalid, setEffectDraftInvalid] = useState(false);
  const effectDraftInvalid =
    effectInputInvalid ||
    payload.scenes.some(
      (scene) =>
        (scene.playbackDrive === "SCROLL" || !!scene.effects?.length) &&
        scene.durationMillis > 60000
    );
  const [drawPath, setDrawPath] = useState(false);

  function setSelectedElementId(id: string | undefined) {
    rawSelectedElementId(id);
    if (id !== undefined) setSelectedEffectId(undefined);
  }
  function setSelectedGraphicId(id: string | undefined) {
    rawSelectedGraphicId(id);
    if (id !== undefined) setSelectedEffectId(undefined);
  }
  function setSelectedGroupId(id: string | undefined) {
    rawSelectedGroupId(id);
    if (id !== undefined) setSelectedEffectId(undefined);
  }
  function setSelectedConnectionId(id: string | undefined) {
    rawSelectedConnectionId(id);
    if (id !== undefined) setSelectedEffectId(undefined);
  }
  function setSelectedChartId(id: string | undefined) {
    rawSelectedChartId(id);
    if (id !== undefined) setSelectedEffectId(undefined);
  }
  function setSelectedSimulationId(id: string | undefined) {
    rawSelectedSimulationId(id);
    if (id !== undefined) setSelectedEffectId(undefined);
  }

  const scene = useMemo(
    () => payload.scenes.find((candidate) => candidate.id === activeSceneId) ?? payload.scenes[0],
    [activeSceneId, payload.scenes]
  );
  const motion = useMemo(() => sceneMotion(scene), [scene]);
  const selected = scene.elements.find((element) => element.id === selectedElementId);
  const selectedLocked = selected ? elementLocked(scene, selected) : false;
  const visibleIds = new Set(visibleElements(scene).map((element) => element.id));
  const selectedConnection = scene.connections.find((edge) => edge.id === selectedConnectionId);
  const connectionLocked = selectedConnection
    ? scene.elements.some(
        (element) =>
          (element.id === selectedConnection.fromElementId ||
            element.id === selectedConnection.toElementId) &&
          elementLocked(scene, element)
      )
    : false;
  const dirty = fingerprint(payload) !== baseline;
  const isCreate = savedProject === undefined;
  const navigationAllowedRef = useVisualNavigationGuard(
    dirty || publicationDirty || chartDraftInvalid || simulationDraftInvalid || effectDraftInvalid
  );

  function undo() {
    endGesture();
    setDrag(undefined);
    setInlineId(undefined);
    setConnectSource(undefined);
    setConnectMode(false);
    undoHistory();
  }
  function redo() {
    endGesture();
    setDrag(undefined);
    setInlineId(undefined);
    setConnectSource(undefined);
    setConnectMode(false);
    redoHistory();
  }

  function updateSelected(change: Partial<VisualElement>) {
    if (
      !selected ||
      groupFor(scene, selected.id)?.locked ||
      (selected.locked && !Object.hasOwn(change, "locked"))
    )
      return;
    setPayload((current) =>
      replaceElement(current, scene.id, selected.id, (element) => {
        const circular = (change.type ?? element.type) === "CIRCLE";
        const side = clamp(
          change.width ?? change.height ?? Math.min(element.width, element.height),
          1,
          SCENE_WIDTH
        );
        const width = circular
          ? side
          : clamp(Math.round(change.width ?? element.width), 1, SCENE_WIDTH);
        const height = circular
          ? side
          : clamp(Math.round(change.height ?? element.height), 1, SCENE_HEIGHT);
        return {
          ...element,
          ...change,
          width,
          height,
          x: clamp(change.x ?? element.x, 0, SCENE_WIDTH - width),
          y: clamp(change.y ?? element.y, 0, SCENE_HEIGHT - height),
          layer: Math.max(0, change.layer ?? element.layer),
        };
      })
    );
    setMessage(undefined);
    setStale(false);
  }

  function addElement(type: VisualElementType) {
    const element = defaultElement(type, scene, payload);
    setPayload((current) =>
      replaceScene(current, scene.id, (currentScene) => ({
        ...currentScene,
        elements: [...currentScene.elements, element],
      }))
    );
    setSelectedElementId(element.id);
    setSelectedGroupId(undefined);
    setSelectedGraphicId(undefined);
    setPanel("properties");
    setConnectMode(false);
    setMessage(undefined);
    setStale(false);
  }

  function removeSelected() {
    if (!selected || selectedLocked || pending) return;
    const remaining = scene.elements.filter((element) => element.id !== selected.id);
    if (connectSource === selected.id) setConnectSource(undefined);
    setInlineId(undefined);
    setSelectedConnectionId(undefined);
    setPayload((current) =>
      replaceScene(current, scene.id, (currentScene) => ({
        ...currentScene,
        elements: remaining,
        groups: groupsWithoutElement(currentScene, selected.id),
        connections: currentScene.connections.filter(
          (connection) =>
            connection.fromElementId !== selected.id && connection.toElementId !== selected.id
        ),
        animations: currentScene.animations.filter(
          (animation) =>
            !(
              (animation.targetType === "ELEMENT" && animation.targetId === selected.id) ||
              (animation.targetType === "CONNECTION" &&
                currentScene.connections.some(
                  (edge) =>
                    edge.id === animation.targetId &&
                    (edge.fromElementId === selected.id || edge.toElementId === selected.id)
                ))
            )
        ),
      }))
    );
    setSelectedElementId(remaining[0]?.id);
  }

  function addScene() {
    let index = payload.scenes.length + 1;
    while (projectIdentifiers(payload).has(`scene-${index}`)) index++;
    const nextScene = { ...createBlankProject().scenes[0], id: `scene-${index}` };
    setPayload((current) => ({ ...current, scenes: [...current.scenes, nextScene] }));
    setActiveSceneId(nextScene.id);
    setSelectedElementId(undefined);
    setSelectedConnectionId(undefined);
    setConnectSource(undefined);
    setInlineId(undefined);
  }

  function copyCurrentScene() {
    if (pending) return;
    const copy = duplicateScene(scene, payload.scenes);
    const index = payload.scenes.findIndex((item) => item.id === scene.id);
    setPayload((current) => ({
      ...current,
      scenes: [...current.scenes.slice(0, index + 1), copy, ...current.scenes.slice(index + 1)],
    }));
    setActiveSceneId(copy.id);
    setSelectedElementId(copy.elements[0]?.id);
    setSelectedConnectionId(undefined);
    setSelectedGraphicId(undefined);
    setInlineId(undefined);
    setConnectSource(undefined);
  }

  function addDiagram() {
    if (pending) return;
    const next = duplicateScene(diagramPreset(diagramKind), payload.scenes);
    setPayload((current) => ({ ...current, scenes: [...current.scenes, next] }));
    setActiveSceneId(next.id);
    setSelectedElementId(
      next.elements.find((item) => item.type === "SEMANTIC_NODE")?.id ?? next.elements[0]?.id
    );
    setSelectedConnectionId(undefined);
    setSelectedGraphicId(undefined);
    setInlineId(undefined);
    setConnectSource(undefined);
  }

  function duplicateSelected() {
    if (!selected || selectedLocked || pending) return;
    const copy = {
      ...selected,
      id: defaultElement(selected.type, scene, payload).id,
      x: clamp(selected.x + 40, 0, SCENE_WIDTH - selected.width),
      y: clamp(selected.y + 40, 0, SCENE_HEIGHT - selected.height),
      layer: Math.max(0, ...scene.elements.map((e) => e.layer)) + 1,
    };
    setPayload((current) =>
      replaceScene(current, scene.id, (target) => ({
        ...target,
        elements: [...target.elements, copy],
      }))
    );
    setSelectedElementId(copy.id);
  }

  function addInfographic() {
    const scenes = cookieSessionPreset();
    setPayload((current) => ({ ...current, scenes: [...current.scenes, ...scenes] }));
    setActiveSceneId(scenes[0].id);
    setSelectedElementId(scenes[0].elements[1].id);
  }

  const fromId = scene.elements.some((element) => element.id === connectionFrom)
    ? connectionFrom
    : scene.elements[0]?.id;
  const toId = scene.elements.some((element) => element.id === connectionTo)
    ? connectionTo
    : scene.elements[1]?.id;

  function addConnection(source = fromId, destination = toId) {
    if (
      !source ||
      !destination ||
      source === destination ||
      !scene.elements.some((element) => element.id === source) ||
      !scene.elements.some((element) => element.id === destination)
    )
      return;
    if (
      scene.connections.some(
        (edge) => edge.fromElementId === source && edge.toElementId === destination
      )
    )
      return;
    let index = 1;
    while (projectIdentifiers(payload).has(`${scene.id}-edge-${index}`)) index++;
    setPayload((current) =>
      replaceScene(current, scene.id, (target) => ({
        ...target,
        connections: [
          ...target.connections,
          { id: `${scene.id}-edge-${index}`, fromElementId: source, toElementId: destination },
        ],
      }))
    );
  }

  function selectConnection(id: string) {
    setSelectedGroupId(undefined);
    setSelectedConnectionId(id);
    setSelectedElementId(undefined);
    setSelectedGraphicId(undefined);
    setInlineId(undefined);
    setPanel("motion");
  }

  function removeConnection(id: string) {
    const edge = scene.connections.find((item) => item.id === id);
    if (
      pending ||
      !edge ||
      scene.elements.some(
        (element) =>
          (element.id === edge.fromElementId || element.id === edge.toElementId) &&
          elementLocked(scene, element)
      )
    )
      return;
    setPayload((current) =>
      replaceScene(current, scene.id, (target) => ({
        ...target,
        connections: target.connections.filter((edge) => edge.id !== id),
        animations: target.animations.filter(
          (animation) => !(animation.targetType === "CONNECTION" && animation.targetId === id)
        ),
      }))
    );
    setSelectedConnectionId(undefined);
  }

  function pointerDown(event: React.PointerEvent<SVGGElement>, element: VisualElement) {
    setSelectedGroupId(undefined);
    if (pending) return;
    setSelectedElementId(element.id);
    setSelectedGroupId(undefined);
    setSelectedGraphicId(undefined);
    setSelectedConnectionId(undefined);
    setPanel("properties");
    if (connectMode) {
      event.preventDefault();
      if (!connectSource) setConnectSource(element.id);
      else if (connectSource !== element.id) {
        addConnection(connectSource, element.id);
        setConnectSource(undefined);
        setConnectMode(false);
      }
      return;
    }
    if (elementLocked(scene, element) || inlineId === element.id) return;
    beginGesture();
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedElementId(element.id);
    setSelectedGroupId(undefined);
    setDrag({
      elementId: element.id,
      startX: event.clientX,
      startY: event.clientY,
      x: element.x,
      y: element.y,
      width: element.width,
      height: element.height,
      mode: "move",
    });
  }

  function selectGroup(id: string | undefined) {
    setSelectedGroupId(id);
    setSelectedElementId(undefined);
    setSelectedConnectionId(undefined);
    setSelectedGraphicId(undefined);
    setInlineId(undefined);
    setPanel("properties");
  }

  function pointerDownGroup(event: React.PointerEvent<SVGGElement>, id: string) {
    if (pending || connectMode) return;
    selectGroup(id);
    const group = scene.groups?.find((item) => item.id === id);
    const bounds = group && groupBounds(scene, group);
    const members = scene.elements.filter((element) => group?.elementIds.includes(element.id));
    if (!group || !bounds || group.locked || members.some((element) => element.locked)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    beginGesture();
    setDrag({
      elementId: id,
      kind: "group",
      startX: event.clientX,
      startY: event.clientY,
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      mode: "move",
      origins: Object.fromEntries(
        members.map((element) => [element.id, { x: element.x, y: element.y }])
      ),
    });
  }

  function nextGroupId() {
    let number = 1;
    while (projectIdentifiers(payload).has(`${scene.id}-group-${number}`)) number++;
    return `${scene.id}-group-${number}`;
  }

  function selectSimulation(id: string | undefined) {
    setSelectedSimulationId(id);
    setSelectedElementId(undefined);
    setSelectedConnectionId(undefined);
    setSelectedGraphicId(undefined);
    setSelectedGroupId(undefined);
    setSelectedChartId(undefined);
    setPanel("simulation");
  }
  function selectEffect(id: string | undefined) {
    setSelectedEffectId(id);
    setSelectedElementId(undefined);
    setSelectedConnectionId(undefined);
    setSelectedGraphicId(undefined);
    setSelectedGroupId(undefined);
    setSelectedChartId(undefined);
    setSelectedSimulationId(undefined);
    setPanel("effects");
  }
  function nextEffectId() {
    let number = 1;
    while (projectIdentifiers(payload).has(scene.id + "-effect-" + number)) number++;
    return scene.id + "-effect-" + number;
  }
  function changeEffect(item: VisualEffect) {
    setPayload((current) =>
      replaceScene(current, scene.id, (target) => ({
        ...target,
        effects: (target.effects ?? []).map((effect) => (effect.id === item.id ? item : effect)),
      }))
    );
  }

  function nextSimulationId() {
    let number = 1;
    while (projectIdentifiers(payload).has(scene.id + "-simulation-" + number)) number++;
    return scene.id + "-simulation-" + number;
  }
  function selectChart(id: string | undefined) {
    setSelectedChartId(id);
    setSelectedGraphicId(undefined);
    setSelectedElementId(undefined);
    setSelectedConnectionId(undefined);
    setSelectedGroupId(undefined);
    setPanel("graphics");
  }
  function nextChartId() {
    let number = 1;
    while (projectIdentifiers(payload).has(`${scene.id}-chart-${number}`)) number++;
    return `${scene.id}-chart-${number}`;
  }

  function pointerMove(event: React.PointerEvent<SVGSVGElement>) {
    if (!drag || pending) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const dx = ((event.clientX - drag.startX) * SCENE_WIDTH) / bounds.width;
    const dy = ((event.clientY - drag.startY) * SCENE_HEIGHT) / bounds.height;
    setPayload((current) =>
      replaceScene(current, scene.id, (target) => applySceneDrag(target, drag, dx, dy))
    );
  }

  function resizeStart(event: React.PointerEvent<SVGRectElement>, element: VisualElement) {
    if (pending || elementLocked(scene, element)) return;
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    beginGesture();
    setDrag({
      elementId: element.id,
      startX: event.clientX,
      startY: event.clientY,
      x: element.x,
      y: element.y,
      width: element.width,
      height: element.height,
      mode: "resize",
    });
  }

  const occupiedHeight = Math.max(
    900,
    ...visibleElements(scene).map((e) => e.y + e.height + 100),
    ...(scene.groups ?? []).flatMap((group) => {
      const bounds = groupBounds(scene, group);
      return bounds ? [bounds.y + bounds.height + 100] : [];
    }),
    ...(scene.graphics ?? []).filter((g) => !g.hidden).map((g) => g.y + g.height + 100),
    ...(scene.effects ?? []).filter((e) => !e.hidden).map((e) => e.y + e.height + 100),
    ...(scene.charts ?? [])
      .filter((chart) => !chart.hidden)
      .map((chart) => chart.y + chart.height + 100),
    ...(scene.simulations ?? [])
      .filter((item) => !item.hidden)
      .map((item) => item.y + item.height + 100)
  );
  const viewportHeight = fullCanvas ? SCENE_HEIGHT : Math.min(SCENE_HEIGHT, occupiedHeight);

  async function save() {
    if (
      !dirty ||
      pending ||
      sessionExpired ||
      chartDraftInvalid ||
      simulationDraftInvalid ||
      effectDraftInvalid
    )
      return;
    setPending(true);
    setMessage(undefined);
    setStale(false);
    const endpoint = isCreate
      ? "/api/workspace/visual-projects"
      : `/api/workspace/visual-projects/${savedProject.id}`;
    const requestBody = isCreate
      ? payload
      : {
          expectedRevisionNumber: savedProject.currentRevisionNumber,
          ...payload,
          changeReason: "Edited in Workspace",
        };
    try {
      const response = await fetch(endpoint, {
        method: isCreate ? "POST" : "PUT",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          [session.csrfHeaderName]: session.csrfToken,
        },
        body: JSON.stringify(requestBody),
      });
      if (response.status === 401 || response.status === 403) {
        setSessionExpired(true);
        setMessage(
          "세션 또는 보안 토큰을 확인하세요. 원본과 공개 설명 입력은 유지됩니다. 필요한 경우 새 탭에서 로그인 후 세션을 확인하세요."
        );
        return;
      }
      if (!response.ok) {
        const code = await workspaceErrorCode(response);
        setStale(code === "STALE_PROJECT_REVISION");
        setMessage(visualProjectErrorMessage(code));
        return;
      }
      const saved = (await response.json()) as WorkspaceVisualProject;
      setSavedProject(saved);
      setPayload({ schemaVersion: saved.schemaVersion, scenes: saved.scenes });
      setBaseline(fingerprint({ schemaVersion: saved.schemaVersion, scenes: saved.scenes }));
      setMessage(`그림을 저장했습니다. (버전 ${saved.currentRevisionNumber})`);
      if (isCreate) {
        navigationAllowedRef.current = true;
        router.push(`/workspace/visual-explanations/${saved.id}`);
      } else {
        router.refresh();
      }
    } catch {
      setMessage("연결하지 못했습니다. 작성한 그림은 이 화면에 남아 있습니다.");
    } finally {
      setPending(false);
    }
  }

  return (
    <fieldset
      disabled={!hydrated}
      className={styles.editor}
      aria-labelledby="visual-project-heading"
      onKeyDown={(event) => {
        const target = event.target as HTMLElement;
        if (target.matches("input,textarea,select") || pending) return;
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
          event.preventDefault();
          if (event.shiftKey) redo();
          else undo();
        }
      }}
    >
      <header className={styles.editorHeader}>
        <div>
          <Link className={styles.backLink} href="/workspace/visual-explanations">
            ← 내 그림
          </Link>
          <p className={styles.eyebrow}>
            {isCreate ? "비공개 그림" : `저장 버전 ${savedProject.currentRevisionNumber}`}
          </p>
          <h1 id="visual-project-heading">{isCreate ? "그림 만들기" : "그림 편집"}</h1>
          <p>도형과 텍스트를 배치하고, 화살표와 모션으로 흐름을 표현하세요.</p>
        </div>
        <button
          className={styles.primaryAction}
          type="button"
          onClick={() => void save()}
          disabled={
            !dirty ||
            pending ||
            sessionExpired ||
            chartDraftInvalid ||
            simulationDraftInvalid ||
            effectDraftInvalid
          }
        >
          {pending ? "저장 중…" : isCreate ? "그림 저장" : "변경 저장"}
        </button>
      </header>

      {sessionExpired && (
        <p role="status">
          <a href="/login" target="_blank" rel="noopener noreferrer">
            새 탭에서 로그인
          </a>{" "}
          <button
            type="button"
            onClick={async () => {
              try {
                const response = await fetch("/api/workspace/owner", {
                  cache: "no-store",
                  signal: AbortSignal.timeout(30_000),
                });
                if (!response.ok) throw new Error();
                const next = (await response.json()) as OwnerSession;
                if (next.provider !== owner.provider || next.providerId !== owner.providerId)
                  throw new Error();
                setSession(next);
                setSessionExpired(false);
                setMessage("세션을 확인했습니다. 입력을 다시 검토한 뒤 저장하세요.");
              } catch {
                setMessage("같은 소유자로 로그인했는지 확인하세요. 입력은 유지됩니다.");
              }
            }}
          >
            원본 편집 세션 확인
          </button>
        </p>
      )}
      <div className={styles.sceneTabs} aria-label="단계와 장면">
        {payload.scenes.map((candidate, index) => (
          <button
            key={candidate.id}
            type="button"
            disabled={pending}
            aria-pressed={candidate.id === scene.id}
            onClick={() => {
              setActiveSceneId(candidate.id);
              setSelectedElementId(candidate.elements[0]?.id);
              setSelectedConnectionId(undefined);
              setConnectSource(undefined);
              setInlineId(undefined);
            }}
          >
            장면 {index + 1}
          </button>
        ))}
        <button type="button" disabled={pending} onClick={addScene}>
          + 장면
        </button>
      </div>

      <div className={styles.sequenceTools} aria-label="단계 편집">
        <button type="button" disabled={pending} onClick={copyCurrentScene}>
          다음 단계로 복제
        </button>
        <button
          type="button"
          disabled={pending || payload.scenes[0].id === scene.id}
          onClick={() =>
            setPayload((current) => ({
              ...current,
              scenes: moveScene(current.scenes, scene.id, -1),
            }))
          }
        >
          앞 단계로 이동
        </button>
        <button
          type="button"
          disabled={pending || payload.scenes.at(-1)?.id === scene.id}
          onClick={() =>
            setPayload((current) => ({
              ...current,
              scenes: moveScene(current.scenes, scene.id, 1),
            }))
          }
        >
          뒤 단계로 이동
        </button>
        <details>
          <summary>시작 도식</summary>
          <label>
            도식 종류
            <select
              value={diagramKind}
              disabled={pending}
              onChange={(event) => setDiagramKind(event.target.value as DiagramKind)}
            >
              {Object.entries(diagramKinds).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button type="button" disabled={pending} onClick={addDiagram}>
            새 장면에 도식 추가
          </button>
          <p>
            예제의 요소·문구·화살표를 자유롭게 수정하세요. 복제한 다음 단계에서 위치·숨김·강조를
            바꿀 수 있습니다.
          </p>
        </details>
      </div>
      <div className={styles.canvasToolbar}>
        <VisualTools
          disabled={pending}
          connect={connectMode}
          onConnect={() => {
            setConnectMode((value) => !value);
            setConnectSource(undefined);
            setInlineId(undefined);
          }}
          onAdd={addElement}
        />
        <div className={styles.historyTools}>
          <button
            type="button"
            disabled={pending || !canUndo}
            onClick={undo}
            aria-label="실행 취소"
          >
            ↶
          </button>
          <button
            type="button"
            disabled={pending || !canRedo}
            onClick={redo}
            aria-label="다시 실행"
          >
            ↷
          </button>
          <label>
            <input
              type="checkbox"
              checked={fullCanvas}
              onChange={(event) => setFullCanvas(event.target.checked)}
            />
            전체 작업지
          </label>
        </div>
      </div>
      {connectMode && (
        <p role="status" className={styles.canvasHelp}>
          {connectSource
            ? "도착 요소를 선택하세요. Esc로 취소합니다."
            : "출발 요소를 선택하세요. Esc로 취소합니다."}
        </p>
      )}
      <div className={styles.editorWorkspace}>
        <aside className={styles.inspector} aria-label="선택 속성">
          <div className={styles.panelTabs} role="tablist" aria-label="편집 패널">
            {(["properties", "motion", "graphics", "simulation", "effects"] as const).map(
              (value) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={panel === value}
                  onClick={() => setPanel(value)}
                >
                  {value === "properties"
                    ? "속성"
                    : value === "motion"
                      ? "모션"
                      : value === "graphics"
                        ? "그래프"
                        : value === "simulation"
                          ? "실험"
                          : "효과·3D"}
                </button>
              )
            )}
          </div>
          {selectedConnection && (
            <label>
              관계 이름
              <input
                maxLength={80}
                value={selectedConnection.label ?? ""}
                disabled={pending || connectionLocked}
                onFocus={beginGesture}
                onBlur={endGesture}
                onChange={(event) =>
                  setPayload((current) =>
                    replaceScene(current, scene.id, (target) => ({
                      ...target,
                      connections: target.connections.map((edge) =>
                        edge.id === selectedConnection.id
                          ? { ...edge, label: event.target.value || null }
                          : edge
                      ),
                    }))
                  )
                }
              />
            </label>
          )}
          <div hidden={panel !== "properties"}>
            {selected ? (
              <>
                <h2>{elementNames[selected.type]}</h2>
                <label>
                  문구
                  <input
                    value={selected.content ?? ""}
                    maxLength={500}
                    disabled={selectedLocked || pending}
                    onFocus={beginGesture}
                    onBlur={endGesture}
                    onChange={(event) => updateSelected({ content: event.target.value || null })}
                  />
                </label>
                <details>
                  <summary>독자에게 보여줄 설명</summary>
                  <label>
                    요소 설명
                    <textarea
                      maxLength={500}
                      value={selected.explanation ?? ""}
                      disabled={selectedLocked || pending}
                      onFocus={beginGesture}
                      onBlur={endGesture}
                      onChange={(event) =>
                        updateSelected({ explanation: event.target.value || null })
                      }
                    />
                  </label>
                  <p>
                    그림을 공개 검토할 때 함께 확인합니다. 독자는 요소를 선택해 이 설명을 읽습니다.
                  </p>
                </details>
                <div className={styles.elementActions}>
                  <button
                    type="button"
                    disabled={selectedLocked || pending}
                    onClick={duplicateSelected}
                  >
                    복제
                  </button>
                  <button
                    type="button"
                    disabled={selectedLocked || pending}
                    onClick={removeSelected}
                  >
                    삭제
                  </button>
                  <button
                    type="button"
                    disabled={selectedLocked || pending}
                    onClick={() => updateSelected({ layer: selected.layer + 1 })}
                  >
                    앞으로
                  </button>
                </div>
                <label className={styles.checkbox}>
                  <input
                    type="checkbox"
                    checked={selected.locked}
                    disabled={pending || !!groupFor(scene, selected.id)?.locked}
                    onChange={(event) => updateSelected({ locked: event.target.checked })}
                  />
                  잠금
                </label>
                <label className={styles.checkbox}>
                  <input
                    type="checkbox"
                    checked={selected.hidden}
                    disabled={pending || selectedLocked}
                    onChange={(event) => updateSelected({ hidden: event.target.checked })}
                  />
                  숨김
                </label>
                <details>
                  <summary>위치·크기</summary>
                  <label>
                    표현 유형
                    <select
                      value={selected.type}
                      disabled={selectedLocked || pending}
                      onChange={(event) =>
                        updateSelected({ type: event.target.value as VisualElementType })
                      }
                    >
                      {Object.entries(elementNames).map(([type, label]) => (
                        <option key={type} value={type}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className={styles.numberGrid}>
                    {(["x", "y", "width", "height", "layer"] as const).map((field) => (
                      <label key={field}>
                        {field}
                        <input
                          type="number"
                          min={field === "width" || field === "height" ? 1 : 0}
                          value={selected[field]}
                          disabled={selectedLocked || pending}
                          onChange={(event) =>
                            updateSelected({ [field]: Number(event.target.value) })
                          }
                        />
                      </label>
                    ))}
                  </div>
                </details>
              </>
            ) : (
              <p className={styles.helper}>
                그림에서 요소를 선택하면 문구와 속성을 바꿀 수 있습니다.
              </p>
            )}
            <GroupInspector
              key={scene.id}
              scene={scene}
              disabled={pending}
              selectedId={selectedGroupId}
              onSelect={selectGroup}
              onChange={(change) =>
                setPayload((current) => replaceScene(current, scene.id, change))
              }
              nextId={nextGroupId}
            />
            <details open>
              <summary>레이어</summary>
              <label>
                선택 요소
                <select
                  value={selected?.id ?? ""}
                  disabled={pending}
                  onChange={(event) => setSelectedElementId(event.target.value || undefined)}
                >
                  <option value="">선택하지 않음</option>
                  {scene.elements.map((element) => (
                    <option key={element.id} value={element.id}>
                      {element.content || elementNames[element.type]}
                      {element.hidden ? " · 숨김" : ""}
                    </option>
                  ))}
                </select>
              </label>
            </details>
            <details>
              <summary>연결선 목록</summary>
              <label>
                출발 요소
                <select
                  value={fromId ?? ""}
                  disabled={pending}
                  onChange={(event) => setConnectionFrom(event.target.value)}
                >
                  {scene.elements.map((element) => (
                    <option key={element.id} value={element.id}>
                      {element.content || elementNames[element.type]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                도착 요소
                <select
                  value={toId ?? ""}
                  disabled={pending}
                  onChange={(event) => setConnectionTo(event.target.value)}
                >
                  {scene.elements.map((element) => (
                    <option key={element.id} value={element.id}>
                      {element.content || elementNames[element.type]}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={pending || !fromId || !toId || fromId === toId}
                onClick={() => addConnection()}
              >
                연결선 추가
              </button>
              <ul>
                {scene.connections.map((edge) => (
                  <li key={edge.id}>
                    <button
                      type="button"
                      onClick={() => {
                        selectConnection(edge.id);
                      }}
                    >
                      {scene.elements.find((element) => element.id === edge.fromElementId)?.content}{" "}
                      → {scene.elements.find((element) => element.id === edge.toElementId)?.content}
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => removeConnection(edge.id)}
                    >
                      연결선 삭제
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          </div>
          <div hidden={panel !== "motion"}>
            <label>
              장면 길이 (ms)
              <input
                type="number"
                min={1}
                max={60000}
                value={scene.durationMillis}
                disabled={pending}
                onChange={(event) =>
                  setPayload((current) =>
                    replaceScene(current, scene.id, (target) => ({
                      ...target,
                      durationMillis: Math.max(1, Number(event.target.value)),
                    }))
                  )
                }
              />
            </label>
            <MotionInspector
              scene={scene}
              selectedElementId={selected?.id}
              selectedConnectionId={selectedConnectionId}
              disabled={pending}
              onChange={(next) =>
                setPayload((current) => replaceScene(current, scene.id, () => next))
              }
            />
          </div>
          <div hidden={panel !== "effects"}>
            <EffectInspector
              items={scene.effects ?? []}
              allItems={payload.scenes.flatMap((s) =>
                (s.effects ?? []).map((effect) => ({ effect, duration: s.durationMillis }))
              )}
              selectedId={selectedEffectId}
              onSelect={selectEffect}
              onChange={changeEffect}
              onAdd={(effect) =>
                setPayload((current) =>
                  replaceScene(current, scene.id, (target) => ({
                    ...target,
                    effects: [...(target.effects ?? []), effect],
                  }))
                )
              }
              onRemove={(id) =>
                setPayload((current) =>
                  replaceScene(current, scene.id, (target) => ({
                    ...target,
                    effects: (target.effects ?? []).filter((e) => e.id !== id),
                  }))
                )
              }
              nextId={nextEffectId}
              duration={scene.durationMillis}
              disabled={pending}
              onValidity={setEffectDraftInvalid}
              drive={scene.playbackDrive ?? "TIMELINE"}
              onDriveChange={(playbackDrive) =>
                setPayload((current) =>
                  replaceScene(current, scene.id, (target) => ({ ...target, playbackDrive }))
                )
              }
              drawPath={drawPath}
              onDrawPathChange={setDrawPath}
            />
          </div>
          <div hidden={panel !== "simulation"}>
            <SimulationInspector
              items={scene.simulations ?? []}
              allItems={payload.scenes.flatMap((item) => item.simulations ?? [])}
              selectedId={selectedSimulationId}
              disabled={pending}
              onSelect={selectSimulation}
              nextId={nextSimulationId}
              onValidity={setSimulationDraftInvalid}
              onAdd={(kind, id) => {
                setPayload((current) =>
                  replaceScene(current, scene.id, (target) => ({
                    ...target,
                    simulations: [...(target.simulations ?? []), simulationStarter(kind, id)],
                  }))
                );
                selectSimulation(id);
              }}
              onChange={(id, change) => {
                const item = scene.simulations?.find((item) => item.id === id);
                if (pending || !item || (item.locked && !Object.hasOwn(change, "locked"))) return;
                setPayload((current) =>
                  replaceScene(current, scene.id, (target) => ({
                    ...target,
                    simulations: target.simulations?.map((item) =>
                      item.id === id ? { ...item, ...change } : item
                    ),
                  }))
                );
              }}
            />
            {selectedSimulationId && (
              <button
                type="button"
                className={styles.chartButton}
                disabled={
                  pending ||
                  scene.simulations?.find((item) => item.id === selectedSimulationId)?.locked
                }
                onClick={() => {
                  setPayload((current) =>
                    replaceScene(current, scene.id, (target) => ({
                      ...target,
                      simulations: target.simulations?.filter(
                        (item) => item.id !== selectedSimulationId
                      ),
                    }))
                  );
                  selectSimulation(undefined);
                }}
              >
                선택 알고리즘 삭제
              </button>
            )}
          </div>
          <div hidden={panel !== "graphics"}>
            <ChartInspector
              charts={scene.charts ?? []}
              allCharts={payload.scenes.flatMap((item) => item.charts ?? [])}
              selectedId={selectedChartId}
              disabled={pending}
              onSelect={selectChart}
              onAdd={(kind, id) => {
                setPayload((current) =>
                  replaceScene(current, scene.id, (target) => ({
                    ...target,
                    charts: [...(target.charts ?? []), chartStarter(kind, id)],
                  }))
                );
                selectChart(id);
              }}
              nextId={nextChartId}
              beginGesture={beginGesture}
              endGesture={endGesture}
              onValidity={setChartDraftInvalid}
              onChange={(id, change) => {
                const chart = scene.charts?.find((item) => item.id === id);
                if (pending || !chart || (chart.locked && !Object.hasOwn(change, "locked"))) return;
                setPayload((current) =>
                  replaceScene(current, scene.id, (target) => ({
                    ...target,
                    charts: target.charts?.map((item) =>
                      item.id === id ? { ...item, ...change } : item
                    ),
                  }))
                );
              }}
            />
            {selectedChartId && (
              <button
                className={styles.chartButton}
                type="button"
                disabled={
                  pending || scene.charts?.find((item) => item.id === selectedChartId)?.locked
                }
                onClick={() => {
                  setPayload((current) =>
                    replaceScene(current, scene.id, (target) => ({
                      ...target,
                      charts: target.charts?.filter((item) => item.id !== selectedChartId),
                    }))
                  );
                  selectChart(undefined);
                }}
              >
                선택 그래프 삭제
              </button>
            )}
            <GraphicInspector
              scene={scene}
              selectedId={selectedGraphicId}
              onSelect={(id) => {
                setSelectedGraphicId(id);
                setSelectedChartId(undefined);
                setSelectedElementId(undefined);
                setSelectedConnectionId(undefined);
              }}
              disabled={pending}
              onChange={(next) =>
                setPayload((current) => replaceScene(current, scene.id, () => next))
              }
            />
          </div>
        </aside>

        <div className={styles.canvasFrame}>
          <div style={{ width: `min(100%, calc(70vh * 1080 / ${viewportHeight}))` }}>
            <MotionPlayer
              key={scene.id}
              motion={motion}
              viewportHeight={viewportHeight}
              effectsInteractive={false}
            >
              <svg
                className={styles.canvas}
                viewBox={`0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}`}
                role="application"
                aria-label="Editable visual explanation scene"
                tabIndex={0}
                onPointerMove={pointerMove}
                onPointerUp={() => {
                  setDrag(undefined);
                  endGesture();
                }}
                onPointerCancel={() => {
                  setDrag(undefined);
                  endGesture();
                }}
                onKeyDown={(event) => {
                  if ((event.target as Element).matches("textarea,input") || pending) return;
                  if (event.key === "Escape") {
                    setConnectMode(false);
                    setConnectSource(undefined);
                    setInlineId(undefined);
                  }
                  const effect = scene.effects?.find((e) => e.id === selectedEffectId);
                  if (effect) {
                    if (effect.locked) return;
                    if (event.key === "Delete" || event.key === "Backspace") {
                      event.preventDefault();
                      setPayload((current) =>
                        replaceScene(current, scene.id, (target) => ({
                          ...target,
                          effects: (target.effects ?? []).filter((e) => e.id !== effect.id),
                        }))
                      );
                      setSelectedEffectId(undefined);
                    }
                    const moves: Record<string, [number, number]> = {
                      ArrowLeft: [-1, 0],
                      ArrowRight: [1, 0],
                      ArrowUp: [0, -1],
                      ArrowDown: [0, 1],
                    };
                    if (moves[event.key]) {
                      event.preventDefault();
                      const [dx, dy] = moves[event.key],
                        step = event.shiftKey ? 10 : 1;
                      changeEffect({
                        ...effect,
                        x: clamp(effect.x + dx * step, 0, SCENE_WIDTH - effect.width),
                        y: clamp(effect.y + dy * step, 0, SCENE_HEIGHT - effect.height),
                      });
                    }
                    return;
                  }
                  if (
                    selectedConnectionId &&
                    scene.connections.some((edge) => edge.id === selectedConnectionId)
                  ) {
                    if (event.key === "Delete" || event.key === "Backspace") {
                      event.preventDefault();
                      removeConnection(selectedConnectionId);
                    }
                    return;
                  }
                  if (
                    selectedGraphicId &&
                    (scene.graphics ?? []).some((graphic) => graphic.id === selectedGraphicId)
                  ) {
                    if (event.key === "Delete" || event.key === "Backspace") {
                      event.preventDefault();
                      setPayload((current) =>
                        replaceScene(current, scene.id, (target) => ({
                          ...target,
                          graphics: (target.graphics ?? []).filter(
                            (graphic) => graphic.id !== selectedGraphicId
                          ),
                        }))
                      );
                      setSelectedGraphicId(undefined);
                    }
                    const graphicMoves: Record<string, [number, number]> = {
                      ArrowLeft: [-1, 0],
                      ArrowRight: [1, 0],
                      ArrowUp: [0, -1],
                      ArrowDown: [0, 1],
                    };
                    if (graphicMoves[event.key]) {
                      event.preventDefault();
                      const [dx, dy] = graphicMoves[event.key];
                      setPayload((current) =>
                        replaceScene(current, scene.id, (target) => ({
                          ...target,
                          graphics: (target.graphics ?? []).map((graphic) =>
                            graphic.id === selectedGraphicId
                              ? {
                                  ...graphic,
                                  x: clamp(
                                    graphic.x + dx * (event.shiftKey ? 10 : 1),
                                    0,
                                    SCENE_WIDTH - graphic.width
                                  ),
                                  y: clamp(
                                    graphic.y + dy * (event.shiftKey ? 10 : 1),
                                    0,
                                    SCENE_HEIGHT - graphic.height
                                  ),
                                }
                              : graphic
                          ),
                        }))
                      );
                    }
                    return;
                  }
                  if (!selected || pending || selectedLocked) return;
                  const moves: Record<string, [number, number]> = {
                    ArrowLeft: [-1, 0],
                    ArrowRight: [1, 0],
                    ArrowUp: [0, -1],
                    ArrowDown: [0, 1],
                  };
                  if (moves[event.key]) {
                    event.preventDefault();
                    const [x, y] = moves[event.key];
                    updateSelected({
                      x: selected.x + x * (event.shiftKey ? 10 : 1),
                      y: selected.y + y * (event.shiftKey ? 10 : 1),
                    });
                  }
                  if (event.key === "Delete" || event.key === "Backspace") {
                    event.preventDefault();
                    removeSelected();
                  }
                }}
              >
                <title>Private editable visual explanation scene</title>
                <rect
                  width={SCENE_WIDTH}
                  height={SCENE_HEIGHT}
                  rx="28"
                  className={styles.background}
                />
                <defs>
                  <marker
                    id="visual-arrow"
                    markerUnits="userSpaceOnUse"
                    markerWidth="18"
                    markerHeight="18"
                    refX="16"
                    refY="9"
                    orient="auto"
                  >
                    <path d="M0,0 L18,9 L0,18 Z" className={styles.arrow} />
                  </marker>
                </defs>
                {scene.elements.length === 0 && !(scene.graphics ?? []).length && (
                  <g pointerEvents="none">
                    <text x="540" y="280" textAnchor="middle" fill="#91a1b5" fontSize="32">
                      도구를 선택해 그림을 시작하세요
                    </text>
                    <text x="540" y="335" textAnchor="middle" fill="#65758a" fontSize="22">
                      도형 · 텍스트 · 화살표 · 모션
                    </text>
                  </g>
                )}
                <GroupLayers
                  scene={scene}
                  selectedId={selectedGroupId}
                  onSelect={selectGroup}
                  onPointerDown={pointerDownGroup}
                  onMove={(id, x, y) => {
                    if (!pending)
                      setPayload((current) =>
                        replaceScene(current, scene.id, (target) => moveGroup(target, id, x, y))
                      );
                  }}
                />
                <RelationshipLayers scene={scene} onSelect={selectConnection} />
                {scene.elements
                  .slice()
                  .sort((left, right) => left.layer - right.layer)
                  .map((element) => {
                    if (!visibleIds.has(element.id)) return null;
                    const label = element.content || element.id;
                    return (
                      <g
                        key={element.id}
                        transform={`translate(${element.x} ${element.y})`}
                        className={elementLocked(scene, element) ? styles.lockedElement : undefined}
                        onPointerDown={(event) => pointerDown(event, element)}
                        tabIndex={0}
                        role="button"
                        aria-label={`그림 요소: ${element.content || elementNames[element.type]}`}
                        onFocus={() => {
                          setSelectedElementId(element.id);
                          setSelectedGroupId(undefined);
                          setSelectedConnectionId(undefined);
                          setSelectedGraphicId(undefined);
                        }}
                        onClick={() => {
                          setSelectedElementId(element.id);
                          setSelectedGroupId(undefined);
                          setSelectedConnectionId(undefined);
                          setSelectedGraphicId(undefined);
                        }}
                        onKeyDown={(event) => {
                          if (
                            event.target !== event.currentTarget ||
                            event.key !== "Enter" ||
                            pending
                          )
                            return;
                          if (connectMode) {
                            event.preventDefault();
                            if (!connectSource) setConnectSource(element.id);
                            else if (connectSource !== element.id) {
                              addConnection(connectSource, element.id);
                              setConnectSource(undefined);
                              setConnectMode(false);
                            }
                          } else if (!elementLocked(scene, element)) {
                            event.preventDefault();
                            setInlineId(element.id);
                            beginGesture();
                          }
                        }}
                        onDoubleClick={() => {
                          if (!elementLocked(scene, element) && !pending) {
                            setInlineId(element.id);
                            beginGesture();
                          }
                        }}
                      >
                        <rect
                          width={element.width}
                          height={element.height}
                          fill="transparent"
                          pointerEvents="all"
                        />
                        {element.type === "SHAPE" &&
                        element.content === null &&
                        (element.width <= 4 || element.height <= 4) ? (
                          element.width <= 4 && element.height <= 4 ? null : (
                            <line
                              x1={element.height > element.width ? element.width / 2 : 0}
                              y1={element.height > element.width ? 0 : element.height / 2}
                              x2={
                                element.height > element.width ? element.width / 2 : element.width
                              }
                              y2={
                                element.height > element.width ? element.height : element.height / 2
                              }
                              stroke="#3c526f"
                              strokeWidth={2}
                              strokeDasharray="8 8"
                            />
                          )
                        ) : isTechnicalSymbol(element.type) ? (
                          <TechnicalSymbol element={element} />
                        ) : element.type === "TEXT" ||
                          element.type === "HEADLINE" ||
                          element.type === "ANNOTATION" ? (
                          <VisualLabel element={{ ...element, x: 0, y: 0 }} />
                        ) : element.type === "CIRCLE" || element.type === "DECISION" ? (
                          <>
                            {element.type === "CIRCLE" ? (
                              <circle
                                cx={element.width / 2}
                                cy={element.height / 2}
                                r={Math.min(element.width, element.height) / 2}
                                fill="#152944"
                                stroke="#8cdec1"
                                strokeWidth={3}
                              />
                            ) : (
                              <polygon
                                points={`${element.width / 2},0 ${element.width},${element.height / 2} ${element.width / 2},${element.height} 0,${element.height / 2}`}
                                fill="#152944"
                                stroke="#f8d788"
                                strokeWidth={3}
                              />
                            )}
                            <VisualLabel
                              element={{
                                ...element,
                                x:
                                  element.type === "DECISION"
                                    ? Math.floor(element.width / 4)
                                    : Math.floor(
                                        (element.width -
                                          Math.floor(
                                            Math.min(element.width, element.height) * 0.66
                                          )) /
                                          2
                                      ),
                                y:
                                  element.type === "DECISION"
                                    ? Math.floor(element.height / 4)
                                    : Math.floor(
                                        (element.height -
                                          Math.floor(
                                            Math.min(element.width, element.height) * 0.66
                                          )) /
                                          2
                                      ),
                                width:
                                  element.type === "DECISION"
                                    ? element.width / 2
                                    : Math.floor(Math.min(element.width, element.height) * 0.66),
                                height:
                                  element.type === "DECISION"
                                    ? element.height / 2
                                    : Math.floor(Math.min(element.width, element.height) * 0.66),
                              }}
                              centered
                            />
                          </>
                        ) : (
                          <>
                            <rect
                              width={element.width}
                              height={element.height}
                              rx="20"
                              fill={element.type === "SHAPE" ? "none" : "#152236"}
                              stroke="#3c526f"
                              strokeWidth={3}
                            />
                            {element.type !== "BAND" && (
                              <VisualLabel
                                element={{ ...element, x: 0, y: 0 }}
                                centered={element.type === "SEMANTIC_NODE"}
                              />
                            )}
                          </>
                        )}
                        {element.id === selected?.id && (
                          <rect
                            width={element.width}
                            height={element.height}
                            rx="12"
                            fill="none"
                            stroke="#b7ddff"
                            strokeWidth={3}
                            strokeDasharray="8 6"
                            pointerEvents="none"
                          />
                        )}
                        {element.id === selected?.id &&
                          !elementLocked(scene, element) &&
                          !pending && (
                            <rect
                              role="button"
                              tabIndex={0}
                              aria-label="크기 조절"
                              x={element.width - 12}
                              y={element.height - 12}
                              width={24}
                              height={24}
                              fill="#a8ceff"
                              stroke="#0b1220"
                              strokeWidth={2}
                              style={{ cursor: "nwse-resize" }}
                              onPointerDown={(event) => resizeStart(event, element)}
                              onKeyDown={(event) => {
                                if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  updateSelected({
                                    width: element.width + 10,
                                    height: element.height + 10,
                                  });
                                }
                              }}
                            />
                          )}
                        {inlineId === element.id && (
                          <foreignObject x={0} y={0} width={element.width} height={element.height}>
                            <textarea
                              autoFocus
                              aria-label="그림에서 문구 편집"
                              className={styles.inlineText}
                              value={element.content ?? ""}
                              maxLength={500}
                              onPointerDown={(event) => event.stopPropagation()}
                              onChange={(event) =>
                                updateSelected({ content: event.target.value || null })
                              }
                              onBlur={() => {
                                setInlineId(undefined);
                                endGesture();
                              }}
                              onKeyDown={(event) => {
                                if (
                                  event.key === "Escape" ||
                                  (event.key === "Enter" && !event.shiftKey)
                                ) {
                                  event.preventDefault();
                                  setInlineId(undefined);
                                  endGesture();
                                }
                              }}
                            />
                          </foreignObject>
                        )}
                        <title>{`${label}${element.locked ? ", locked" : ""}`}</title>
                      </g>
                    );
                  })}
                {(scene.graphics ?? [])
                  .filter((graphic) => !graphic.hidden)
                  .map((graphic) => (
                    <g
                      key={graphic.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`그래픽: ${graphic.label}`}
                      style={{ cursor: "grab" }}
                      onFocus={() => {
                        setSelectedGraphicId(graphic.id);
                        setSelectedChartId(undefined);
                        setSelectedConnectionId(undefined);
                        setSelectedElementId(undefined);
                        setPanel("graphics");
                      }}
                      onPointerDown={(event) => {
                        if (pending) return;
                        event.preventDefault();
                        event.currentTarget.setPointerCapture(event.pointerId);
                        beginGesture();
                        setSelectedGraphicId(graphic.id);
                        setSelectedChartId(undefined);
                        setSelectedConnectionId(undefined);
                        setSelectedElementId(undefined);
                        setPanel("graphics");
                        setDrag({
                          elementId: graphic.id,
                          startX: event.clientX,
                          startY: event.clientY,
                          x: graphic.x,
                          y: graphic.y,
                          width: graphic.width,
                          height: graphic.height,
                          mode: "move",
                          kind: "graphic",
                        });
                      }}
                    >
                      <MotionGraphicView
                        graphic={graphic}
                        time={graphicReferenceMillis(
                          (scene.graphics ?? []).filter((g) => !g.hidden),
                          scene.durationMillis
                        )}
                        duration={scene.durationMillis}
                        reference
                      />
                      {selectedGraphicId === graphic.id && (
                        <rect
                          x={graphic.x}
                          y={graphic.y}
                          width={graphic.width}
                          height={graphic.height}
                          fill="none"
                          stroke="#b7ddff"
                          strokeWidth={3}
                          strokeDasharray="8 6"
                          pointerEvents="none"
                        />
                      )}
                      {selectedGraphicId === graphic.id && !pending && (
                        <rect
                          role="button"
                          tabIndex={0}
                          aria-label="그래픽 크기 조절"
                          x={graphic.x + graphic.width - 12}
                          y={graphic.y + graphic.height - 12}
                          width={24}
                          height={24}
                          fill="#a8ceff"
                          style={{ cursor: "nwse-resize" }}
                          onPointerDown={(event) => {
                            event.stopPropagation();
                            event.preventDefault();
                            event.currentTarget.setPointerCapture(event.pointerId);
                            beginGesture();
                            setDrag({
                              elementId: graphic.id,
                              startX: event.clientX,
                              startY: event.clientY,
                              x: graphic.x,
                              y: graphic.y,
                              width: graphic.width,
                              height: graphic.height,
                              mode: "resize",
                              kind: "graphic",
                            });
                          }}
                        />
                      )}
                    </g>
                  ))}
                {(scene.effects ?? [])
                  .filter((effect) => !effect.hidden)
                  .map((effect) => (
                    <g
                      key={effect.id}
                      onPointerDown={(event) => {
                        selectEffect(effect.id);
                        if (pending || effect.locked) return;
                        event.preventDefault();
                        event.currentTarget.setPointerCapture(event.pointerId);
                        beginGesture();
                        setDrag({
                          elementId: effect.id,
                          startX: event.clientX,
                          startY: event.clientY,
                          x: effect.x,
                          y: effect.y,
                          width: effect.width,
                          height: effect.height,
                          mode: "move",
                          kind: "effect",
                        });
                      }}
                    >
                      <EffectLayer
                        effect={effect}
                        selected={selectedEffectId === effect.id}
                        duration={scene.durationMillis}
                        disabled={pending}
                        drawPath={drawPath}
                        onChange={changeEffect}
                        onSelect={() => selectEffect(effect.id)}
                        onGestureStart={beginGesture}
                        onGestureEnd={endGesture}
                      />
                      {selectedEffectId === effect.id && !effect.locked && (
                        <rect
                          x={effect.x + effect.width - 22}
                          y={effect.y + effect.height - 22}
                          width={22}
                          height={22}
                          fill="#8bd3ff"
                          onPointerDown={(event) => {
                            event.stopPropagation();
                            event.preventDefault();
                            event.currentTarget.setPointerCapture(event.pointerId);
                            beginGesture();
                            setDrag({
                              elementId: effect.id,
                              startX: event.clientX,
                              startY: event.clientY,
                              x: effect.x,
                              y: effect.y,
                              width: effect.width,
                              height: effect.height,
                              mode: "resize",
                              kind: "effect",
                            });
                          }}
                        />
                      )}
                    </g>
                  ))}
                {(scene.charts ?? [])
                  .filter((chart) => !chart.hidden)
                  .map((chart) => (
                    <g
                      key={chart.id}
                      onPointerDown={(event) => {
                        selectChart(chart.id);
                        if (pending || chart.locked) return;
                        event.preventDefault();
                        event.currentTarget.setPointerCapture(event.pointerId);
                        beginGesture();
                        setDrag({
                          elementId: chart.id,
                          startX: event.clientX,
                          startY: event.clientY,
                          x: chart.x,
                          y: chart.y,
                          width: chart.width,
                          height: chart.height,
                          mode: "move",
                          kind: "chart",
                        });
                      }}
                    >
                      <ChartLayer
                        chart={chart}
                        headers={{ [session.csrfHeaderName]: session.csrfToken }}
                        onSelect={() => selectChart(chart.id)}
                      />
                      {selectedChartId === chart.id && (
                        <rect
                          x={chart.x}
                          y={chart.y}
                          width={chart.width}
                          height={chart.height}
                          fill="none"
                          stroke="#b7ddff"
                          strokeWidth={3}
                          strokeDasharray="8 6"
                          pointerEvents="none"
                        />
                      )}
                    </g>
                  ))}
                {(scene.simulations ?? [])
                  .filter((item) => !item.hidden)
                  .map((item) => (
                    <g
                      key={item.id}
                      onPointerDown={(event) => {
                        selectSimulation(item.id);
                        if (pending || item.locked) return;
                        beginGesture();
                        setDrag({
                          elementId: item.id,
                          startX: event.clientX,
                          startY: event.clientY,
                          x: item.x,
                          y: item.y,
                          width: item.width,
                          height: item.height,
                          mode: "move",
                          kind: "simulation",
                        });
                      }}
                    >
                      <SimulationLayer
                        simulation={item}
                        headers={{ [session.csrfHeaderName]: session.csrfToken }}
                        onSelect={() => selectSimulation(item.id)}
                      />
                      {selectedSimulationId === item.id && (
                        <rect
                          x={item.x}
                          y={item.y}
                          width={item.width}
                          height={item.height}
                          fill="none"
                          stroke="#b7ddff"
                          strokeWidth={3}
                          strokeDasharray="8 6"
                          pointerEvents="none"
                        />
                      )}
                    </g>
                  ))}
              </svg>
            </MotionPlayer>
          </div>
          {scene.animations.some((animation) => animation.motionVersion === 1) && (
            <div className={styles.motionTracks} aria-label="모션 시간선">
              {scene.animations
                .filter((animation) => animation.motionVersion === 1)
                .map((animation, index) => (
                  <div key={animation.id}>
                    <span>
                      {animation.property === "HIGHLIGHT" ? "강조" : "이동"} {index + 1}
                    </span>
                    <div>
                      <button
                        type="button"
                        aria-label={`모션 ${index + 1} 설정`}
                        onClick={() => setPanel("motion")}
                        style={{
                          marginLeft: `${(100 * animation.startMillis) / scene.durationMillis}%`,
                          width: `${Math.max(2, (100 * animation.durationMillis * (animation.repeatCount ?? 1)) / scene.durationMillis)}%`,
                        }}
                      >
                        {(animation.startMillis / 1000).toFixed(1)}s
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}
          <p className={styles.canvasHelp}>
            드래그로 이동 · 모서리로 크기 조절 · 더블클릭으로 문구 수정 · 화살표 도구로 연결
          </p>
        </div>
      </div>
      <details className={styles.secondaryPanel}>
        <summary>파일 다운로드·글에 사용할 그림 공개</summary>{" "}
        {savedProject && (
          <SavedSceneExport
            key={`${savedProject.id}:${savedProject.currentRevisionNumber}`}
            project={savedProject}
            dirty={dirty}
            disabled={pending}
          />
        )}
        {savedProject && (
          <VisualPublication
            project={savedProject}
            owner={owner}
            dirty={dirty}
            disabled={pending}
            onPendingChange={setPending}
            onDirtyChange={setPublicationDirty}
          />
        )}
      </details>
      <details className={styles.secondaryPanel}>
        <summary>기존 예제 불러오기</summary>
        <p className={styles.helper}>
          빈 장면에서 직접 그릴 수 있습니다. 예제는 필요한 경우에만 가져옵니다.
        </p>
        <div className={styles.elementActions}>
          <button
            type="button"
            disabled={pending || payload.scenes.some((item) => item.id.startsWith("cookies-"))}
            onClick={addInfographic}
          >
            쿠키·세션 예제 장면 추가
          </button>{" "}
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              let index = 1;
              while (payload.scenes.some((item) => item.id === `backlog-example-${index}`)) index++;
              const next = backlogGraphicPreset(`backlog-example-${index}`);
              setPayload((current) => ({ ...current, scenes: [...current.scenes, next] }));
              setActiveSceneId(next.id);
              setSelectedElementId(next.elements[0]?.id);
            }}
          >
            전송 적체 모션 예시 장면 추가
          </button>
        </div>
      </details>
      {(dirty || chartDraftInvalid || simulationDraftInvalid || effectDraftInvalid) && (
        <p className={styles.unsaved} role="status">
          저장하지 않은 변경이 있습니다
        </p>
      )}
      {message && (
        <div className={styles.message} role="alert">
          <p>{message}</p>
          {stale && (
            <button type="button" onClick={() => window.location.reload()}>
              저장된 그림 다시 불러오기
            </button>
          )}
        </div>
      )}
    </fieldset>
  );
}
