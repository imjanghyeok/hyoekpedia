import type { ReviewedSimulation, SimulationCell, SimulationTrace } from "./simulation-types";
const colors = {
  DEFAULT: "#8bd3ff",
  ACTIVE: "#f1c875",
  DONE: "#81d8b7",
  OUTSIDE: "#33445c",
  MISS: "#ee9eab",
};
function font(cell: SimulationCell) {
  let cap = Math.min(18, cell.height - 8);
  if (cell.detail && cell.shape === "CARD" && cell.height < 44) cap = Math.min(cap, 12);
  const units = [...cell.label].reduce((sum, char) => {
    const point = char.codePointAt(0)!;
    const unit =
      point > 0xffff
        ? 1.2
        : point < 32 || point > 126 || "WMwm@#%".includes(char)
          ? 1
          : /[A-Z]/.test(char)
            ? 0.9
            : /[a-z0-9]/.test(char)
              ? 0.65
              : 0.7;
    return sum + unit;
  }, 0);
  return Math.max(8, Math.min(cap, Math.floor((cell.width - 8) / Math.max(1, units))));
}
/** Numeric application-owned geometry; never executes authored SVG or algorithm code. */
export function SimulationFrame({
  simulation,
  trace,
  step,
  animate = false,
}: {
  simulation: ReviewedSimulation;
  trace: SimulationTrace;
  step: number;
  animate?: boolean;
}) {
  const palette = [
    "#8bd3ff",
    "#81d8b7",
    "#c5a1f3",
    "#ee9eab",
    "#f1c875",
    "#7bd8dc",
    "#b2bcf5",
    "#edae7a",
  ];
  const color = (cell: SimulationCell) =>
    cell.key.startsWith("server-") && cell.tone !== "ACTIVE"
      ? palette[cell.value]
      : colors[cell.tone];
  const frame = trace.frames[Math.max(0, Math.min(trace.frames.length - 1, step))];
  return (
    <g transform={`translate(${simulation.x} ${simulation.y})`} data-simulation-step={step}>
      <rect y={88} width={simulation.width} height={simulation.height - 88} fill="#0b1220" />

      {frame.links.map((link, index) => {
        const color = link.active ? "#f1c875" : "#536a83";
        const dx = link.x2 - link.x1,
          dy = link.y2 - link.y1,
          length = Math.hypot(dx, dy);
        const ux = dx / length,
          uy = dy / length;
        return (
          <g key={index}>
            <line
              {...{ x1: link.x1, y1: link.y1, x2: link.x2, y2: link.y2 }}
              stroke={color}
              strokeWidth={link.active ? 3 : 1}
            />
            {link.label && (
              <>
                <rect
                  x={(link.x1 + link.x2) / 2 - Math.min(80, link.label.length * 7.2 + 12) / 2}
                  y={(link.y1 + link.y2) / 2 - 12}
                  width={Math.min(80, link.label.length * 7.2 + 12)}
                  height={24}
                  fill="#0b1220"
                />
                <text
                  x={(link.x1 + link.x2) / 2}
                  y={(link.y1 + link.y2) / 2 + 5}
                  fill={color}
                  fontSize={12}
                  textAnchor="middle"
                >
                  {link.label}
                </text>
              </>
            )}
            {(link.active || link.label) && length > 12 && (
              <path
                d={`M${link.x2 - ux * 10 + uy * 5},${link.y2 - uy * 10 - ux * 5} L${link.x2},${link.y2} L${link.x2 - ux * 10 - uy * 5},${link.y2 - uy * 10 + ux * 5}`}
                fill="none"
                stroke={color}
                strokeWidth={2}
              />
            )}
          </g>
        );
      })}
      {frame.cells.map((cell) => {
        const bar = cell.shape === "BAR",
          card = cell.shape === "CARD";
        return (
          <g
            key={cell.key}
            style={{ transition: animate ? "transform 250ms ease" : "none" }}
            transform={`translate(${cell.x} ${cell.y})`}
          >
            {cell.shape === "NODE" ? (
              <circle
                cx={cell.width / 2}
                cy={cell.height / 2}
                r={Math.min(cell.width, cell.height) / 2}
                fill={color(cell)}
              >
                <title>{cell.detail}</title>
              </circle>
            ) : (
              <rect width={cell.width} height={cell.height} rx={bar ? 2 : 8} fill={color(cell)} />
            )}
            {cell.label && (
              <text
                x={cell.width / 2}
                y={bar ? -8 : cell.detail && cell.height < 44 ? 15 : cell.height / 2 + 5}
                fontSize={font(cell)}
                fill={bar || cell.tone === "OUTSIDE" ? "#e8f1ff" : "#0b1220"}
                textAnchor="middle"
              >
                {cell.label}
              </text>
            )}
            {cell.detail && cell.width >= 36 && (
              <text
                x={cell.width / 2}
                y={card ? cell.height - 8 : cell.height + 20}
                fontSize={12}
                fill={card && cell.tone !== "OUTSIDE" ? "#142234" : "#c7d9eb"}
                textAnchor="middle"
              >
                {cell.detail}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}
