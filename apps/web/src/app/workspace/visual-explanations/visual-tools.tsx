import type { VisualElementType } from "./visual-project-types";
import styles from "./visual-explanations.module.css";

export const elementNames: Record<VisualElementType, string> = {
  SEMANTIC_NODE: "카드",
  TEXT: "텍스트",
  HEADLINE: "큰 제목",
  ANNOTATION: "주석",
  SHAPE: "사각형",
  BAND: "구간 띠",
  CIRCLE: "원",
  DECISION: "분기",
  BROWSER: "브라우저",
  SERVER: "서버",
  DATABASE: "데이터베이스",
  COOKIE: "쿠키",
};
const basic: VisualElementType[] = [
  "SEMANTIC_NODE",
  "TEXT",
  "SHAPE",
  "CIRCLE",
  "DECISION",
  "HEADLINE",
  "ANNOTATION",
  "BAND",
];
function ToolIcon({ type }: { type: VisualElementType | "CONNECT" }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
      {type === "CIRCLE" ? (
        <circle cx="12" cy="12" r="8" />
      ) : type === "DECISION" ? (
        <path d="M12 2 22 12 12 22 2 12Z" />
      ) : type === "CONNECT" ? (
        <path d="M3 18 20 5m-7 0h7v7" />
      ) : ["TEXT", "HEADLINE", "ANNOTATION"].includes(type) ? (
        <>
          <path d="M5 5h14M12 5v14m-4 0h8" />
        </>
      ) : (
        <rect x="3" y="5" width="18" height="14" rx={type === "SEMANTIC_NODE" ? 3 : 0} />
      )}
    </svg>
  );
}
export function VisualTools({
  disabled,
  connect,
  onConnect,
  onAdd,
}: {
  disabled: boolean;
  connect: boolean;
  onConnect: () => void;
  onAdd: (type: VisualElementType) => void;
}) {
  return (
    <div className={styles.drawingTools} role="toolbar" aria-label="그림 도구">
      {basic.map((type) => (
        <button
          key={type}
          type="button"
          disabled={disabled}
          onClick={() => onAdd(type)}
          aria-label={`${elementNames[type]} 추가`}
        >
          <ToolIcon type={type} />
          <span>{elementNames[type]}</span>
        </button>
      ))}
      <button
        type="button"
        aria-label="연결 도구"
        aria-pressed={connect}
        disabled={disabled}
        onClick={onConnect}
      >
        <ToolIcon type="CONNECT" />
        <span>화살표</span>
      </button>
      <details>
        <summary>기술 심볼</summary>
        <div>
          {(["BROWSER", "SERVER", "DATABASE", "COOKIE"] as const).map((type) => (
            <button key={type} type="button" disabled={disabled} onClick={() => onAdd(type)}>
              {elementNames[type]} 추가
            </button>
          ))}
        </div>
      </details>
    </div>
  );
}
