import { quickMotion, type QuickMotion } from "./quick-motion";
import type { VisualAnimation, VisualScene } from "./visual-project-types";
import {
  motionPreset,
  nextMotionId,
  canAddSequenceMotion,
  sequentialMotionPreset,
} from "./scene-motion";
import styles from "./visual-explanations.module.css";

export function MotionInspector({
  scene,
  disabled,
  onChange,
  selectedElementId,
  selectedConnectionId,
}: {
  scene: VisualScene;
  selectedElementId?: string;
  selectedConnectionId?: string;
  disabled: boolean;
  onChange: (scene: VisualScene) => void;
}) {
  const effects: Array<{ effect: QuickMotion; label: string; symbol: string; hint: string }> = [
    { effect: "FORWARD", label: "한 번 이동", symbol: "● →", hint: "화살표를 따라 한 번 이동" },
    { effect: "ROUND_TRIP", label: "왕복", symbol: "⇄", hint: "같은 연결선으로 갔다 돌아오기" },
    { effect: "REPEAT", label: "반복 이동", symbol: "↻", hint: "같은 방향으로 세 번 이동" },
    { effect: "PULSE", label: "깜빡임", symbol: "✦", hint: "선택한 도형을 세 번 강조" },
    { effect: "ARRIVAL", label: "도착 강조", symbol: "→ ✦", hint: "이동한 뒤 도착 도형 강조" },
  ];
  const playable = scene.animations.filter(
    (item) =>
      item.motionVersion === 1 &&
      (item.property === "CONNECTION_PROGRESS" || item.property === "HIGHLIGHT")
  );
  function update(id: string, patch: Partial<VisualAnimation>) {
    onChange({
      ...scene,
      animations: scene.animations.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  }
  function add(highlight: boolean) {
    const target = highlight
      ? (scene.elements.find((element) => element.id === selectedElementId)?.id ??
        scene.elements[0]?.id)
      : (scene.connections.find((edge) => edge.id === selectedConnectionId)?.id ??
        scene.connections[0]?.id);
    if (!target) return;
    onChange({
      ...scene,
      animations: [
        ...scene.animations,
        {
          id: nextMotionId(scene),
          targetType: highlight ? "ELEMENT" : "CONNECTION",
          targetId: target,
          motionVersion: 1,
          property: highlight ? "HIGHLIGHT" : "CONNECTION_PROGRESS",
          startMillis: 0,
          durationMillis: 1000,
        },
      ],
    });
  }
  const invalidTiming =
    (playable.length > 0 && scene.durationMillis > 60000) ||
    playable.some(
      (item) =>
        item.durationMillis < 500 ||
        item.startMillis < 0 ||
        item.startMillis + item.durationMillis * (item.repeatCount ?? 1) > scene.durationMillis
    );
  return (
    <section aria-label="흐름 애니메이션 편집">
      <h2>그림에 움직임 넣기</h2>
      <p className={styles.helper}>
        그림에서 도형이나 화살표를 선택하고 아래 효과를 누르세요. 이어서 아래 재생 버튼으로
        확인합니다. 새 효과는 이전 효과 뒤에 이어 붙습니다.
      </p>
      <p className={styles.selectionHint}>
        {selectedElementId
          ? `선택한 도형: ${scene.elements.find((e) => e.id === selectedElementId)?.content ?? "도형"}`
          : selectedConnectionId
            ? "연결선 선택됨 · 이동 효과를 골라보세요"
            : "도형은 깜빡임, 연결선은 이동 효과를 사용할 수 있습니다."}
      </p>
      <div className={styles.effectGallery}>
        {effects.map(({ effect, label, symbol, hint }) => {
          const target = effect === "PULSE" ? selectedElementId : selectedConnectionId;
          const next = quickMotion(scene, effect, target);
          return (
            <button
              type="button"
              key={effect}
              disabled={disabled || next === scene}
              onClick={() => onChange(next)}
              title={hint}
              aria-label={`${label} 적용`}
            >
              <span className={styles.effectSymbol} aria-hidden="true">
                {symbol}
              </span>
              <strong>{label}</strong>
              <small>{hint}</small>
            </button>
          );
        })}
      </div>
      <details className={styles.editorDetails}>
        <summary>전체 연결과 개별 모션 추가</summary>
        <p className={styles.helper}>
          빛 이동과 요소 강조를 시간 순서로 구성합니다. 도착 강조는 이동이 끝나는 시간에 추가하세요.
          공개는 저장 후 별도 검토합니다.
        </p>
        <div className={styles.elementActions}>
          <button
            type="button"
            disabled={disabled || !canAddSequenceMotion(scene)}
            onClick={() => onChange(sequentialMotionPreset(scene))}
          >
            연결 순서로 모션 추가
          </button>
          <button
            type="button"
            disabled={
              disabled ||
              !scene.connections.length ||
              scene.animations.length > 94 ||
              scene.durationMillis > 55200
            }
            onClick={() => onChange(motionPreset(scene, true))}
          >
            왕복 이동 묶음 추가
          </button>
          <button
            type="button"
            disabled={disabled || !scene.connections.length || scene.animations.length >= 100}
            onClick={() => add(false)}
          >
            빛 이동 추가
          </button>
          <button
            type="button"
            disabled={disabled || !scene.elements.length || scene.animations.length >= 100}
            onClick={() => add(true)}
          >
            요소 강조 추가
          </button>
        </div>
      </details>
      {invalidTiming && (
        <p role="alert">
          모션 장면은 60초 이하입니다. 각 모션은 500ms 이상이며, 시작 + 이동 시간 × 반복 횟수가 장면
          길이 안에 들어가야 합니다.
        </p>
      )}
      {scene.animations.length > playable.length && (
        <p>
          기존 비활성 모션 및 OPACITY/POSITION/SCALE 데이터는 보존하고 자동 재생하지 않습니다. 새
          모션으로 의도를 명시해 작성하세요.
        </p>
      )}
      {playable.map((item, index) => (
        <details key={item.id} className={styles.editorDetails}>
          <summary>
            모션 {index + 1} · {item.property === "HIGHLIGHT" ? "요소 강조" : "빛 이동"} ·{" "}
            {(item.startMillis / 1000).toFixed(1)}초 시작
          </summary>
          <fieldset disabled={disabled}>
            <legend>
              모션 {index + 1} · {item.property === "HIGHLIGHT" ? "요소 강조" : "빛 이동"}
            </legend>
            <label>
              모션 대상
              <select
                value={item.targetId}
                onChange={(event) => update(item.id, { targetId: event.target.value })}
              >
                {item.targetType === "ELEMENT"
                  ? scene.elements.map((element) => (
                      <option key={element.id} value={element.id}>
                        {element.content || element.id}
                      </option>
                    ))
                  : scene.connections.map((edge) => (
                      <option key={edge.id} value={edge.id}>
                        {
                          scene.elements.find((element) => element.id === edge.fromElementId)
                            ?.content
                        }{" "}
                        →{" "}
                        {scene.elements.find((element) => element.id === edge.toElementId)?.content}
                      </option>
                    ))}
              </select>
            </label>
            <div className={styles.numberGrid}>
              <label>
                시작 시간 (ms)
                <input
                  type="number"
                  min={0}
                  max={60000}
                  value={item.startMillis}
                  onChange={(event) => update(item.id, { startMillis: Number(event.target.value) })}
                />
              </label>
              <label>
                이동·강조 시간 (ms)
                <input
                  type="number"
                  min={500}
                  max={60000}
                  value={item.durationMillis}
                  onChange={(event) =>
                    update(item.id, { durationMillis: Number(event.target.value) })
                  }
                />
              </label>
              <label>
                반복 횟수
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={item.repeatCount ?? 1}
                  onChange={(event) => update(item.id, { repeatCount: Number(event.target.value) })}
                />
              </label>
              {item.property === "CONNECTION_PROGRESS" && (
                <label>
                  빛 크기
                  <input
                    type="number"
                    min={6}
                    max={24}
                    value={item.size ?? 12}
                    onChange={(event) => update(item.id, { size: Number(event.target.value) })}
                  />
                </label>
              )}
            </div>
            <label>
              가속 방식
              <select
                value={item.easing ?? "LINEAR"}
                onChange={(event) =>
                  update(item.id, { easing: event.target.value as VisualAnimation["easing"] })
                }
              >
                <option value="LINEAR">일정한 속도</option>
                <option value="EASE_IN_OUT">부드러운 출발·도착</option>
              </select>
            </label>
            {item.property === "CONNECTION_PROGRESS" && (
              <label>
                이동 방향
                <select
                  value={item.direction ?? "FORWARD"}
                  onChange={(event) =>
                    update(item.id, {
                      direction: event.target.value as VisualAnimation["direction"],
                    })
                  }
                >
                  <option value="FORWARD">출발 → 도착</option>
                  <option value="REVERSE">도착 → 출발</option>
                </select>
              </label>
            )}
            <label>
              모션 색상
              <select
                value={item.color ?? "CYAN"}
                onChange={(event) =>
                  update(item.id, { color: event.target.value as VisualAnimation["color"] })
                }
              >
                <option value="CYAN">하늘색</option>
                <option value="GOLD">금색</option>
                <option value="PURPLE">보라색</option>
                <option value="GREEN">초록색</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...scene,
                  animations: scene.animations.filter((animation) => animation.id !== item.id),
                })
              }
            >
              모션 삭제
            </button>
          </fieldset>
        </details>
      ))}
    </section>
  );
}
