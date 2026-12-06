import {
  SCENE_HEIGHT,
  SCENE_WIDTH,
  type VisualElement,
  type VisualScene,
} from "./visual-project-types";
export const diagramKinds = {
  architecture: "구조도",
  sequence: "시퀀스",
  flow: "순서도",
  state: "상태도",
  er: "ER 관계",
  network: "네트워크",
  dependency: "의존성",
  dag: "DAG",
  tree: "트리",
  memory: "메모리",
  deployment: "배포 구성",
  c4: "C4 시스템 경계",
} as const;
export type DiagramKind = keyof typeof diagramKinds;

/** Starting examples are editable scene data, not a claim about the author's production system. */
export function diagramPreset(kind: DiagramKind): VisualScene {
  const elements: VisualElement[] = [];
  const connections: VisualScene["connections"] = [];
  const groups: NonNullable<VisualScene["groups"]> = [];
  function node(
    id: string,
    text: string,
    x: number,
    y: number,
    type: VisualElement["type"] = "SEMANTIC_NODE",
    width = 260,
    height = 140
  ) {
    elements.push({
      id: `diagram-${kind}-${id}`,
      type,
      content: text,
      x,
      y,
      width,
      height,
      layer: elements.length + 1,
      hidden: false,
      locked: false,
    });
    return `diagram-${kind}-${id}`;
  }
  function edge(from: string, to: string, label?: string) {
    connections.push({
      id: `diagram-${kind}-edge-${connections.length + 1}`,
      fromElementId: `diagram-${kind}-${from}`,
      toElementId: `diagram-${kind}-${to}`,
      label,
    });
  }
  function group(id: string, label: string, members: string[]) {
    groups.push({
      id: `diagram-${kind}-${id}`,
      label,
      elementIds: members.map((member) => `diagram-${kind}-${member}`),
      locked: false,
      hidden: false,
    });
  }
  node("heading", diagramKinds[kind], 70, 65, "HEADLINE", 940, 90);
  switch (kind) {
    case "architecture":
      node("client", "클라이언트", 80, 280, "BROWSER");
      node("app", "애플리케이션", 730, 280, "SERVER");
      node("db", "저장소", 730, 650, "DATABASE", 260, 210);
      edge("client", "app", "요청");
      edge("app", "db", "조회");
      group("application-group", "애플리케이션 영역", ["app", "db"]);
      break;
    case "sequence":
      node("left", "보내는 쪽", 80, 230);
      node("right", "받는 쪽", 740, 230);
      node("left-life", "", 208, 410, "BAND", 4, 680);
      node("right-life", "", 868, 410, "BAND", 4, 680);
      node("request-start", "", 208, 500, "SHAPE", 4, 30);
      node("request-end", "", 868, 500, "SHAPE", 4, 30);
      node("response-start", "", 868, 900, "SHAPE", 4, 30);
      node("response-end", "", 208, 900, "SHAPE", 4, 30);
      edge("request-start", "request-end", "요청 메시지");
      edge("response-start", "response-end", "응답 메시지");
      break;
    case "flow":
      node("start", "입력", 410, 230);
      node("test", "조건?", 410, 530, "DECISION", 260, 200);
      node("yes", "조건 충족", 80, 940);
      node("no", "다른 경로", 740, 940);
      edge("start", "test");
      edge("test", "yes", "예");
      edge("test", "no", "아니오");
      break;
    case "state":
      node("draft", "작성 중", 80, 300);
      node("review", "검토 중", 740, 300);
      node("done", "완료", 740, 780);
      edge("draft", "review", "검토 요청");
      edge("review", "draft", "수정 요청");
      edge("review", "done", "승인");
      break;
    case "er":
      node("parent", "부모\nPK id\n이름", 80, 300, "SEMANTIC_NODE", 320, 260);
      node("child", "자식\nPK id\nFK parent_id", 680, 300, "SEMANTIC_NODE", 320, 260);
      edge("parent", "child", "1 : N");
      node("note", "FK는 관계를 참조한다", 80, 670, "ANNOTATION", 920, 100);
      break;
    case "network":
      node("device", "단말", 80, 300);
      node("router", "라우터", 740, 300);
      node("destination", "목적지", 740, 780, "SERVER");
      edge("device", "router", "서브넷 A");
      edge("router", "destination", "다음 홉");
      break;
    case "dependency":
      node("ui", "표현 계층", 80, 250);
      node("usecase", "유스케이스", 740, 250);
      node("domain", "도메인", 740, 730);
      edge("ui", "usecase", "사용");
      edge("usecase", "domain", "의존");
      break;
    case "dag":
      node("input", "입력", 410, 230);
      node("a", "작업 A", 80, 570);
      node("b", "작업 B", 740, 570);
      node("join", "결과 합치기", 410, 960);
      edge("input", "a");
      edge("input", "b");
      edge("a", "join");
      edge("b", "join");
      break;
    case "tree":
      node("root", "루트", 410, 230);
      node("a", "왼쪽", 80, 600);
      node("b", "오른쪽", 740, 600);
      node("leaf", "리프", 80, 1000);
      edge("root", "a");
      edge("root", "b");
      edge("a", "leaf");
      break;
    case "memory":
      node("stack", "지역 변수\n참조", 80, 300, "SEMANTIC_NODE", 320, 260);
      node("heap", "힙 객체\n필드 · 값", 680, 300, "SEMANTIC_NODE", 320, 260);
      node("alias", "다른 참조", 80, 850, "SEMANTIC_NODE", 320, 140);
      edge("stack", "heap", "주소로 참조");
      edge("alias", "heap");
      break;
    case "deployment":
      node("reader", "브라우저", 80, 200, "BROWSER");
      node("proxy", "프록시", 740, 640, "SERVER");
      node("service", "서비스", 80, 640, "SERVER");
      node("db", "DB", 80, 1030, "DATABASE", 260, 180);
      edge("reader", "proxy");
      edge("proxy", "service");
      edge("service", "db");
      group("host-group", "호스트 경계", ["proxy", "service", "db"]);
      break;
    case "c4":
      node("person", "사용자", 80, 280);
      node("system", "대상 시스템", 660, 440, "SERVER", 300, 220);
      node("external", "외부 시스템", 80, 1020, "SERVER", 300, 210);
      edge("person", "system", "사용");
      edge("system", "external");
      group("system-group", "시스템 경계", ["system"]);
      break;
  }
  return {
    id: `diagram-${kind}-scene`,
    width: SCENE_WIDTH,
    height: SCENE_HEIGHT,
    durationMillis: 8000,
    elements,
    connections,
    groups,
    animations: [],
  };
}
