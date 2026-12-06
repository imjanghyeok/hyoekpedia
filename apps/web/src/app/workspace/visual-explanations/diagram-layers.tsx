import type { PointerEvent } from "react";
import type { VisualScene } from "./visual-project-types";
import { connectionGeometry } from "./scene-motion";
import { visibleElements, groupBounds, relationshipBounds } from "./visual-groups";
import { VisualLabel, visualLabelLayout } from "./technical-symbols";
export function GroupLayers({
  scene,
  selectedId,
  onSelect,
  onPointerDown,
  onMove,
}: {
  scene: VisualScene;
  selectedId?: string;
  onSelect: (id: string) => void;
  onPointerDown: (event: PointerEvent<SVGGElement>, id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
}) {
  return (
    <>
      {(scene.groups ?? []).map((group) => {
        const bounds = groupBounds(scene, group);
        if (!bounds) return null;
        const caption = {
          ...bounds,
          id: group.id,
          type: "ANNOTATION" as const,
          content: group.label,
          x: bounds.x + 12,
          y: bounds.y + 12,
          width: bounds.width - 24,
          height: 44,
          layer: 0,
          locked: false,
          hidden: false,
        };
        return (
          <g
            key={group.id}
            tabIndex={0}
            role="button"
            aria-label={`그룹: ${group.label || "이름 없음"}`}
            onFocus={() => onSelect(group.id)}
            onPointerDown={(event) => onPointerDown(event, group.id)}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return;
              const directions: Record<string, [number, number]> = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
              };
              const direction = directions[event.key];
              if (direction) {
                event.preventDefault();
                event.stopPropagation();
                const unit = event.shiftKey ? 10 : 1;
                onMove(group.id, direction[0] * unit, direction[1] * unit);
              } else if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect(group.id);
              }
            }}
          >
            <rect
              {...bounds}
              rx={18}
              fill="none"
              stroke={selectedId === group.id ? "#9cc7ff" : "#56738b"}
              strokeWidth={3}
              strokeDasharray="12 8"
              style={{ cursor: group.locked ? "default" : "move" }}
            />
            <VisualLabel element={caption} minimumFont={24} maximumFont={28} />
          </g>
        );
      })}
    </>
  );
}
export function RelationshipLayers({
  scene,
  onSelect,
}: {
  scene: VisualScene;
  onSelect: (id: string) => void;
}) {
  const elements = visibleElements(scene);
  return (
    <>
      {scene.connections.map((connection) => {
        const from = elements.find((element) => element.id === connection.fromElementId);
        const to = elements.find((element) => element.id === connection.toElementId);
        if (!from || !to) return null;
        const geometry = connectionGeometry(from, to);
        if (!geometry) return null;
        const bounds = relationshipBounds(geometry);
        const validLabel =
          !connection.label ||
          (bounds.width >= 48 &&
            visualLabelLayout(connection.label, bounds.width, bounds.height, 20, 24));
        return (
          <g key={connection.id} onClick={() => onSelect(connection.id)}>
            <path
              d={`M${geometry.x1} ${geometry.y1} L${geometry.x2} ${geometry.y2}`}
              fill="none"
              stroke="#9cc7ff"
              strokeWidth={6}
              markerEnd="url(#visual-arrow)"
              tabIndex={0}
              role="button"
              aria-label="연결선 선택"
              style={{ cursor: "pointer" }}
              onFocus={() => onSelect(connection.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect(connection.id);
                }
              }}
            />
            {connection.label && (
              <g style={{ cursor: "pointer" }}>
                <rect {...bounds} rx={8} fill="#0b1220" />
                {validLabel ? (
                  <VisualLabel
                    element={{
                      ...bounds,
                      id: connection.id,
                      type: "ANNOTATION",
                      content: connection.label,
                      layer: 0,
                      locked: false,
                      hidden: false,
                    }}
                    centered
                    minimumFont={20}
                    maximumFont={24}
                  />
                ) : (
                  <text x={bounds.x} y={bounds.y + 24} fill="#ff9c9c" fontSize={20}>
                    이름·연결 간격 확인
                  </text>
                )}
              </g>
            )}
          </g>
        );
      })}
    </>
  );
}
