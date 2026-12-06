import { graphicProblem } from "../../../components/visual-motion/motion-graphics";
import type { VisualGraphic, VisualScene } from "./visual-project-types";
import styles from "./visual-explanations.module.css";

const names = {
  QUEUE: "대기열 누적",
  COUNTER: "수치 변화",
  LINE_CHART: "시간별 선 그래프",
  STATE: "상태·단계 설명",
  CONNECTOR: "관계 연결·해제",
  STACK: "스택 push·pop",
};

const hints = {
  QUEUE: "쌓였다가 빠지는 대기량",
  COUNTER: "숫자가 올라가거나 내려가는 모습",
  LINE_CHART: "시간에 따른 변화 추세",
  STATE: "준비 → 실행 → 완료 같은 단계",
  CONNECTOR: "연결되거나 끊어지는 관계",
  STACK: "항목을 쌓고 마지막부터 꺼내기",
};
function GraphicThumbnail({ kind }: { kind: VisualGraphic["kind"] }) {
  return (
    <svg viewBox="0 0 120 52" className={styles.graphThumbnail} aria-hidden="true">
      {kind === "COUNTER" ? (
        <text x="60" y="36" textAnchor="middle" fill="currentColor" fontSize="30">
          42<tspan fontSize="15"> ↗</tspan>
        </text>
      ) : kind === "LINE_CHART" ? (
        <>
          <path d="M12 6V44H112" fill="none" stroke="currentColor" opacity=".35" />
          <path
            d="M14 36L35 28L55 32L77 15L108 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
          />
        </>
      ) : kind === "STATE" ? (
        <>
          <rect x="6" y="16" width="28" height="22" rx="6" fill="currentColor" opacity=".25" />
          <path d="M40 27H55M51 23L55 27L51 31" stroke="currentColor" fill="none" />
          <rect x="63" y="16" width="44" height="22" rx="6" fill="currentColor" />
        </>
      ) : kind === "CONNECTOR" ? (
        <>
          <circle cx="20" cy="26" r="12" fill="currentColor" />
          <circle cx="100" cy="26" r="12" fill="currentColor" />
          <path d="M36 26H84" stroke="currentColor" strokeWidth="3" strokeDasharray="6 4" />
        </>
      ) : kind === "STACK" ? (
        <>
          {[0, 1, 2].map((n) => (
            <rect
              key={n}
              x="30"
              y={4 + n * 15}
              width="60"
              height="11"
              rx="3"
              fill="currentColor"
              opacity={1 - n * 0.25}
            />
          ))}
        </>
      ) : (
        <>
          {[0, 1, 2, 3].map((n) => (
            <rect
              key={n}
              x={10 + n * 26}
              y="16"
              width="20"
              height="20"
              rx="4"
              fill="currentColor"
              opacity={1 - n * 0.18}
            />
          ))}
        </>
      )}
    </svg>
  );
}

export function GraphicInspector({
  scene,
  disabled,
  onChange,
  selectedId,
  onSelect,
}: {
  scene: VisualScene;
  selectedId?: string;
  onSelect?: (id: string) => void;
  disabled: boolean;
  onChange: (scene: VisualScene) => void;
}) {
  const graphics = scene.graphics ?? [];
  function update(id: string, patch: Partial<VisualGraphic>) {
    onChange({
      ...scene,
      graphics: graphics.map((graphic) => (graphic.id === id ? { ...graphic, ...patch } : graphic)),
    });
  }
  function add(kind: VisualGraphic["kind"]) {
    let n = 1;
    const ids = new Set([
      ...graphics.map((g) => g.id),
      ...scene.elements.map((e) => e.id),
      ...scene.connections.map((e) => e.id),
      ...scene.animations.map((e) => e.id),
    ]);
    while (ids.has(`${scene.id}-graphic-${n}`)) n++;
    const top =
      Math.max(
        0,
        ...scene.elements.map((e) => e.y + e.height),
        ...graphics.map((g) => g.y + g.height)
      ) + 24;
    const graphic: VisualGraphic = {
      id: `${scene.id}-graphic-${n}`,
      kind,
      x: 80,
      y: Math.min(top, 1520),
      width: 920,
      height: kind === "STACK" ? 400 : 320,
      label: names[kind],
      unit: kind === "STATE" || kind === "STACK" ? "" : "개",
      maxValue: kind === "CONNECTOR" ? 1 : kind === "STACK" ? 3 : 100,
      color: "CYAN",
      hidden: false,
      keyframes: [
        { timeMillis: 0, value: 0, text: kind === "STACK" ? "" : "변화 전" },
        {
          timeMillis: scene.durationMillis,
          value: kind === "CONNECTOR" ? 1 : kind === "STACK" ? 2 : 100,
          text: kind === "STACK" ? "B\nA" : "변화 후",
        },
      ],
    };
    onChange({ ...scene, graphics: [...graphics, graphic] });
    onSelect?.(graphic.id);
  }
  return (
    <section aria-label="설명용 모션 그래픽 편집">
      <h2>변화를 보여주는 그래프</h2>
      <p className={styles.helper}>
        표현할 모습을 고르면 그림에 추가됩니다. 이름과 처음·마지막 값을 바꾸고 아래 재생 버튼을
        눌러보세요. 그래프도 그림에서 움직이거나 크기를 바꿀 수 있습니다.
      </p>
      <div className={styles.effectGallery}>
        {(Object.keys(names) as Array<VisualGraphic["kind"]>).map((kind) => (
          <button
            key={kind}
            type="button"
            aria-label={`${names[kind]} 추가`}
            disabled={disabled || graphics.length >= 20 || scene.durationMillis > 60000}
            onClick={() => add(kind)}
          >
            <GraphicThumbnail kind={kind} />
            <strong>{names[kind]}</strong>
            <small>{hints[kind]}</small>
          </button>
        ))}
      </div>
      {graphics.length > 0 && (
        <label>
          그래픽 선택
          <select
            value={graphics.find((item) => item.id === selectedId)?.id ?? graphics[0].id}
            onChange={(event) => onSelect?.(event.target.value)}
          >
            {graphics.map((graphic) => (
              <option key={graphic.id} value={graphic.id}>
                {graphic.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {graphics
        .filter(
          (graphic) =>
            !onSelect ||
            graphic.id === (graphics.find((item) => item.id === selectedId)?.id ?? graphics[0]?.id)
        )
        .map((graphic, index) => (
          <fieldset key={graphic.id} disabled={disabled}>
            <legend>
              그래픽 {index + 1} · {names[graphic.kind]}
            </legend>
            {graphicProblem(graphic, scene.durationMillis) && (
              <p role="alert">{graphicProblem(graphic, scene.durationMillis)}</p>
            )}
            <label>
              그래픽 이름
              <input
                value={graphic.label}
                maxLength={60}
                onChange={(e) => update(graphic.id, { label: e.target.value })}
              />
            </label>
            <p className={styles.helper}>
              {hints[graphic.kind]} · 0초에서 {(scene.durationMillis / 1000).toFixed(1)}초까지
              재생합니다.
            </p>
            <div className={styles.numberGrid}>
              {([0, graphic.keyframes.length - 1] as const).map((frameIndex, index) => (
                <label key={index}>
                  {index === 0 ? "처음 값" : "마지막 값"}
                  <input
                    type="number"
                    min={0}
                    max={graphic.maxValue}
                    value={graphic.keyframes[frameIndex].value}
                    onChange={(e) =>
                      update(graphic.id, {
                        keyframes: graphic.keyframes.map((frame, i) =>
                          i === frameIndex
                            ? {
                                ...frame,
                                value: Math.max(
                                  0,
                                  Math.min(graphic.maxValue, Number(e.target.value))
                                ),
                              }
                            : frame
                        ),
                      })
                    }
                  />
                </label>
              ))}
            </div>
            {(graphic.kind === "STATE" || graphic.kind === "STACK") && (
              <div className={styles.numberGrid}>
                {([0, graphic.keyframes.length - 1] as const).map((frameIndex, index) => (
                  <label key={index}>
                    {index === 0 ? "처음 내용" : "마지막 내용"}
                    <textarea
                      maxLength={160}
                      rows={2}
                      value={graphic.keyframes[frameIndex].text}
                      onChange={(e) =>
                        update(graphic.id, {
                          keyframes: graphic.keyframes.map((frame, i) =>
                            i === frameIndex ? { ...frame, text: e.target.value } : frame
                          ),
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            )}
            <details className={styles.editorDetails}>
              <summary>그래프 세부 설정</summary>
              <label>
                표현
                <select
                  value={graphic.kind}
                  onChange={(e) =>
                    update(graphic.id, { kind: e.target.value as VisualGraphic["kind"] })
                  }
                >
                  {Object.entries(names).map(([kind, label]) => (
                    <option key={kind} value={kind}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <div className={styles.numberGrid}>
                {(["x", "y", "width", "height"] as const).map((key) => (
                  <label key={key}>
                    {{ x: "왼쪽", y: "위쪽", width: "너비", height: "높이" }[key]}
                    <input
                      type="number"
                      value={graphic[key]}
                      min={
                        key === "width"
                          ? graphic.kind === "LINE_CHART"
                            ? 480
                            : graphic.kind === "CONNECTOR"
                              ? graphic.orientation === "VERTICAL"
                                ? 160
                                : 120
                              : 240
                          : key === "height"
                            ? graphic.kind === "QUEUE" ||
                              graphic.kind === "LINE_CHART" ||
                              (graphic.kind === "CONNECTOR" && graphic.orientation === "VERTICAL")
                              ? 240
                              : 160
                            : 0
                      }
                      max={key === "x" || key === "width" ? 1080 : 1920}
                      onChange={(e) => update(graphic.id, { [key]: Number(e.target.value) })}
                    />
                  </label>
                ))}
                <label>
                  최대값
                  <input
                    type="number"
                    min={1}
                    max={graphic.kind === "STACK" ? 20 : 1000000}
                    value={graphic.maxValue}
                    onChange={(e) => update(graphic.id, { maxValue: Number(e.target.value) })}
                  />
                </label>
              </div>
              {graphic.kind === "CONNECTOR" && (
                <label>
                  관계 방향
                  <select
                    value={graphic.orientation ?? "HORIZONTAL"}
                    onChange={(e) =>
                      update(graphic.id, {
                        orientation: e.target.value as VisualGraphic["orientation"],
                      })
                    }
                  >
                    <option value="HORIZONTAL">가로</option>
                    <option value="VERTICAL">세로</option>
                  </select>
                </label>
              )}
              <label>
                값 변화 방식
                <select
                  value={graphic.interpolation ?? "LINEAR"}
                  onChange={(e) =>
                    update(graphic.id, {
                      interpolation: e.target.value as VisualGraphic["interpolation"],
                    })
                  }
                >
                  <option value="LINEAR">시간 사이에서 점진적으로 변화</option>
                  <option value="STEP">다음 시점에 한 번에 변경</option>
                </select>
              </label>
              <label>
                단위
                <input
                  value={graphic.unit}
                  maxLength={16}
                  onChange={(e) => update(graphic.id, { unit: e.target.value })}
                />
              </label>
              <label>
                색상
                <select
                  value={graphic.color}
                  onChange={(e) =>
                    update(graphic.id, { color: e.target.value as VisualGraphic["color"] })
                  }
                >
                  <option value="CYAN">하늘색</option>
                  <option value="GOLD">금색</option>
                  <option value="PURPLE">보라색</option>
                  <option value="GREEN">초록색</option>
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={graphic.hidden}
                  onChange={(e) => update(graphic.id, { hidden: e.target.checked })}
                />
                공개 그림에서 숨김
              </label>
              <p>시간은 0부터 시작해 오름차순으로 입력합니다. 60초 이하, 최대 20시점입니다.</p>
              {graphic.keyframes.map((frame, i) => (
                <fieldset key={i}>
                  <legend>시점 {i + 1}</legend>
                  <label>
                    시간 (ms)
                    <input
                      type="number"
                      min={0}
                      max={scene.durationMillis}
                      value={frame.timeMillis}
                      onChange={(e) =>
                        update(graphic.id, {
                          keyframes: graphic.keyframes.map((f, n) =>
                            n === i ? { ...f, timeMillis: Number(e.target.value) } : f
                          ),
                        })
                      }
                    />
                  </label>
                  <label>
                    값
                    <input
                      type="number"
                      min={0}
                      max={graphic.maxValue}
                      value={frame.value}
                      onChange={(e) =>
                        update(graphic.id, {
                          keyframes: graphic.keyframes.map((f, n) =>
                            n === i ? { ...f, value: Number(e.target.value) } : f
                          ),
                        })
                      }
                    />
                  </label>
                  <label>
                    상태 설명
                    <textarea
                      rows={graphic.kind === "STACK" ? 3 : 1}
                      value={frame.text}
                      maxLength={160}
                      onChange={(e) =>
                        update(graphic.id, {
                          keyframes: graphic.keyframes.map((f, n) =>
                            n === i ? { ...f, text: e.target.value } : f
                          ),
                        })
                      }
                    />
                  </label>
                  <button
                    type="button"
                    disabled={i === 0 || graphic.keyframes.length < 2}
                    onClick={() =>
                      update(graphic.id, { keyframes: graphic.keyframes.filter((_, n) => n !== i) })
                    }
                  >
                    시점 삭제
                  </button>
                </fieldset>
              ))}
              <button
                type="button"
                disabled={
                  graphic.keyframes.length >= 20 ||
                  graphic.keyframes.at(-1)!.timeMillis >= scene.durationMillis
                }
                onClick={() =>
                  update(graphic.id, {
                    keyframes: [
                      ...graphic.keyframes,
                      {
                        timeMillis: scene.durationMillis,
                        value: graphic.keyframes.at(-1)!.value,
                        text: graphic.kind === "STACK" ? graphic.keyframes.at(-1)!.text : "",
                      },
                    ],
                  })
                }
              >
                마지막 시점 추가
              </button>
            </details>
            <button
              type="button"
              onClick={() =>
                onChange({ ...scene, graphics: graphics.filter((g) => g.id !== graphic.id) })
              }
            >
              그래픽 삭제
            </button>
          </fieldset>
        ))}
    </section>
  );
}
