import type { VisualGraphic, VisualScene } from "./visual-project-types";

/** Illustrative rates, not a measurement of any production server. */
export function backlogGraphicPreset(id: string): VisualScene {
  const values = [
    { timeMillis: 0, value: 0, text: "" },
    { timeMillis: 5000, value: 400, text: "" },
    { timeMillis: 45000, value: 0, text: "" },
  ];
  const graphic = (
    key: string,
    kind: VisualGraphic["kind"],
    y: number,
    height: number,
    label: string,
    keyframes = values
  ): VisualGraphic => ({
    id: `${id}-${key}`,
    kind,
    x: 80,
    y,
    width: 920,
    height,
    label,
    unit: "개",
    maxValue: 400,
    color: "CYAN",
    hidden: false,
    keyframes,
  });
  return {
    id,
    width: 1080,
    height: 1920,
    durationMillis: 45000,
    elements: [
      {
        id: `${id}-title`,
        type: "TEXT",
        content: "빠르게 만들고 느리게 보내면?",
        x: 80,
        y: 40,
        width: 920,
        height: 100,
        layer: 0,
        hidden: false,
        locked: false,
      },
      {
        id: `${id}-server`,
        type: "SERVER",
        content: "메시지 생성 서버",
        x: 100,
        y: 180,
        width: 360,
        height: 240,
        layer: 1,
        hidden: false,
        locked: false,
      },
      {
        id: `${id}-receiver`,
        type: "BROWSER",
        content: "느린 전송 경로 · 20개/초",
        x: 610,
        y: 180,
        width: 360,
        height: 240,
        layer: 1,
        hidden: false,
        locked: false,
      },
      {
        id: `${id}-assumption`,
        type: "TEXT",
        content: "설명용 가정 · 같은 크기의 메시지 · 타일은 최대값의 비율",
        x: 80,
        y: 440,
        width: 920,
        height: 100,
        layer: 0,
        hidden: false,
        locked: false,
      },
    ],
    connections: [
      { id: `${id}-send`, fromElementId: `${id}-server`, toElementId: `${id}-receiver` },
    ],
    animations: [
      {
        id: `${id}-packet`,
        targetType: "CONNECTION",
        targetId: `${id}-send`,
        property: "CONNECTION_PROGRESS",
        startMillis: 0,
        durationMillis: 1000,
        repeatCount: 5,
        motionVersion: 1,
        color: "CYAN",
      },
      {
        id: `${id}-drain-packet`,
        targetType: "CONNECTION",
        targetId: `${id}-send`,
        property: "CONNECTION_PROGRESS",
        startMillis: 5000,
        durationMillis: 4000,
        repeatCount: 10,
        motionVersion: 1,
        color: "GOLD",
      },
    ],
    graphics: [
      graphic("queue", "QUEUE", 560, 300, "서버 전송 대기"),
      graphic("chart", "LINE_CHART", 890, 300, "전송 대기량 · 시간(초)"),
      {
        ...graphic("rate", "COUNTER", 1230, 160, "생산 속도", [
          { timeMillis: 0, value: 100, text: "" },
          { timeMillis: 4999, value: 100, text: "" },
          { timeMillis: 5000, value: 10, text: "" },
        ]),
        unit: "개/초",
      },
      graphic("phase", "STATE", 1410, 280, "무엇이 일어나고 있을까?", [
        {
          timeMillis: 0,
          value: 0,
          text: "생산 100개/초, 전송 20개/초. 매초 80개가 서버에 남습니다.",
        },
        {
          timeMillis: 5000,
          value: 1,
          text: "400개가 쌓였습니다. 생산을 10개/초로 줄여도 대기는 매초 10개씩만 줄어듭니다.",
        },
        {
          timeMillis: 45000,
          value: 2,
          text: "생산을 줄인 뒤 40초가 지나야 대기 메시지가 모두 비워집니다.",
        },
      ]),
    ],
  };
}
