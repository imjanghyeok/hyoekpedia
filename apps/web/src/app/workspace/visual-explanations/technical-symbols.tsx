import type { VisualElement } from "./visual-project-types";

export const technicalSymbols = {
  BROWSER: {
    label: "브라우저",
    color: "#9cc7ff",
    path: "M8 18 H92 V82 H8 Z M8 34 H92 M16 26 H20 M26 26 H30 M36 26 H40 M24 48 H76 M24 60 H60",
  },
  SERVER: {
    label: "서버",
    color: "#c4adff",
    path: "M16 8 H84 V92 H16 Z M16 36 H84 M16 64 H84 M26 22 H32 M26 50 H32 M26 78 H32 M48 22 H72 M48 50 H72 M48 78 H72",
  },
  DATABASE: {
    label: "세션 저장소",
    color: "#8cdec1",
    path: "M12 22 C12 4 88 4 88 22 V78 C88 96 12 96 12 78 Z M12 22 C12 40 88 40 88 22 M12 50 C12 68 88 68 88 50",
  },
  COOKIE: {
    label: "세션 식별자",
    color: "#f8d788",
    path: "M20 12 H80 V88 H20 Z M30 26 H70 M30 38 H56 M42 56 A8 8 0 1 1 58 56 A8 8 0 1 1 42 56 M50 64 V76",
  },
} as const;

export function isTechnicalSymbol(
  type: VisualElement["type"]
): type is keyof typeof technicalSymbols {
  return type in technicalSymbols;
}

function widthUnits(point: string) {
  const code = point.codePointAt(0)!;
  if (code > 0xffff) return 1.2;
  if (code < 32 || code > 126) return 1;
  if ("WMwm@#%".includes(point)) return 1;
  if (/[A-Z]/.test(point)) return 0.9;
  if (/[a-z0-9]/.test(point)) return 0.65;
  return 0.7;
}
const textUnits = (text: string) =>
  Array.from(text).reduce((sum, point) => sum + widthUnits(point), 0);

// Mirrors safe static export wrapping. Labels never execute markup or fall back to private IDs.
export function visualLabelLayout(
  content: string,
  width: number,
  height: number,
  minimumFont = 8,
  maximumFont = 32
) {
  const paragraphs = content.replace(/\r\n?/g, "\n").replace(/\t/g, " ").split("\n");
  const longestWord = Math.max(
    0,
    ...paragraphs.flatMap((p) => p.split(/[\s\u0085·/]+/).map(textUnits))
  );
  const spacing = paragraphs.some((p) => /[\s\u0085·/]/.test(p)) ? 1 : 0;
  for (let font = maximumFont; font >= minimumFont; font -= 2) {
    const capacity = (width - 8) / font;
    if (capacity < Math.max(1, longestWord + spacing)) continue;
    const lines = paragraphs.flatMap((paragraph) => {
      const points = Array.from(paragraph);
      if (!points.length) return [""];
      const result: string[] = [];
      for (let offset = 0; offset < points.length;) {
        let length = 0,
          width = 0;
        while (
          offset + length < points.length &&
          width + widthUnits(points[offset + length]) <= capacity + 0.000001
        ) {
          width += widthUnits(points[offset + length]);
          length++;
        }
        if (!length) return [];
        if (offset + length < points.length) {
          for (let index = length - 1; index >= 0; index--) {
            if (/[\s\u0085·/]/.test(points[offset + index])) {
              length = index + 1;
              break;
            }
          }
        }
        result.push(points.slice(offset, offset + length).join(""));
        offset += length;
      }
      return result;
    });
    if (lines.length * (font + 4) > height - 8) continue;
    return { font, lines };
  }
  return null;
}

export function VisualLabel({
  element,
  centered = false,
  minimumFont,
  maximumFont,
}: {
  element: VisualElement;
  centered?: boolean;
  minimumFont?: number;
  maximumFont?: number;
}) {
  if (!element.content) return null;
  const layout = visualLabelLayout(
    element.content,
    element.width,
    element.height,
    minimumFont ?? (element.type === "HEADLINE" ? 32 : element.type === "ANNOTATION" ? 28 : 8),
    maximumFont ?? (element.type === "HEADLINE" ? 52 : element.type === "ANNOTATION" ? 28 : 32)
  );
  if (!layout) return null;
  const { font, lines } = layout;
  return (
    <text
      textAnchor={centered ? "middle" : "start"}
      fill={element.type === "ANNOTATION" ? "#9eb0c8" : "#e8f1ff"}
      fontFamily="Arial,sans-serif"
      fontSize={font}
      fontWeight={element.type === "HEADLINE" ? 700 : undefined}
      xmlSpace="preserve"
    >
      {lines.map((line, i) => {
        const x = centered ? element.x + Math.floor(element.width / 2) : element.x + 4;
        const y = centered
          ? element.y + Math.floor((element.height - lines.length * (font + 4)) / 2) + font
          : element.y + 4 + font;
        return (
          <tspan key={i} x={x} y={y + i * (font + 4)}>
            {line}
          </tspan>
        );
      })}
    </text>
  );
}

export function TechnicalSymbol({ element }: { element: VisualElement }) {
  if (!isTechnicalSymbol(element.type)) return null;
  const symbol = technicalSymbols[element.type];
  const size = Math.min(element.width * 0.8, element.height * 0.62);
  const labelY = Math.ceil(element.height * 0.69);
  return (
    <>
      <g
        transform={`translate(${(element.width - size) / 2} ${element.height * 0.03}) scale(${size / 100})`}
      >
        <path
          d={symbol.path}
          fill="none"
          stroke={symbol.color}
          strokeWidth={4}
          strokeLinejoin="round"
        />
      </g>
      <VisualLabel
        element={{ ...element, x: 0, y: labelY, height: element.height - labelY }}
        centered
      />
    </>
  );
}
