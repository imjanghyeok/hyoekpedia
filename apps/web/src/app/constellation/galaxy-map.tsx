import type { GalaxySky } from "./graph-types";
import { celestialAppearance, celestialDust, skyHref } from "./observation-query";
import styles from "./constellation.module.css";

// A spanning forest of actual cross-galaxy links, attached to a separate navigation root.
// These coordinates describe navigation, never fabricated article relationships.
export function galaxyTree(sky: GalaxySky) {
  const adjacency = new Map(sky.galaxies.map((g) => [g.root, [] as string[]]));
  for (const route of sky.routes) {
    adjacency.get(route.source)?.push(route.target);
    adjacency.get(route.target)?.push(route.source);
  }
  const visited = new Set<string>();
  const placed: { root: string; parent: string | null; x: number; y: number }[] = [];
  let leaf = 0;
  const visit = (root: string, parent: string | null, depth: number) => {
    visited.add(root);
    const children = (adjacency.get(root) || []).filter((s) => !visited.has(s)).sort();
    const item = { root, parent, x: 0, y: depth * 160 + 90 };
    placed.push(item);
    const descendants = children
      .filter((s) => !visited.has(s))
      .map((s) => visit(s, root, depth + 1));
    item.x = descendants.length
      ? descendants.reduce((sum, p) => sum + p.x, 0) / descendants.length
      : leaf++ * 180;
    return item;
  };
  for (const g of sky.galaxies) if (!visited.has(g.root)) visit(g.root, null, 0);
  const center = (Math.max(0, leaf - 1) * 180) / 2;
  return placed.map((p) => ({ ...p, x: p.x - center }));
}

export function GalaxyMap({ sky }: { sky: GalaxySky }) {
  const points = galaxyTree(sky),
    byRoot = new Map(points.map((p) => [p.root, p]));
  const width = Math.max(560, ...points.map((p) => Math.abs(p.x) * 2 + 180));
  const height = Math.max(430, ...points.map((p) => p.y + 110));
  return (
    <nav aria-label="전체 하늘의 은하" className={styles.galaxySpace}>
      <svg
        viewBox={`${-width / 2} -60 ${width} ${height + 60}`}
        role="group"
        aria-label="은하 탐색 지도"
      >
        <text x="0" y="-28" textAnchor="middle" fill="#b5c9c5" fontSize="12">
          전체 하늘
        </text>
        <g aria-hidden="true" fill="none" stroke="#8da9bb55" strokeDasharray="3 7">
          {points.map((p) => {
            const parent = p.parent ? byRoot.get(p.parent)! : { x: 0, y: -15 };
            return (
              <path
                data-navigation-route
                key={p.root}
                d={`M${parent.x},${parent.y} Q${p.x},${parent.y} ${p.x},${p.y}`}
              />
            );
          })}
        </g>
        {points.map((p) => {
          const galaxy = sky.galaxies.find((g) => g.root === p.root)!;
          const appearance = celestialAppearance(p.root);
          return (
            <a
              key={p.root}
              href={skyHref(p.root)}
              aria-label={`${galaxy.title} 은하 · ${galaxy.count}개의 글`}
            >
              <g transform={`translate(${p.x},${p.y})`}>
                <ellipse
                  className={styles.galaxyHalo}
                  cx="0"
                  cy="0"
                  rx="71"
                  ry="40"
                  fill="#547e9a"
                  opacity="0.12"
                />
                <g aria-hidden="true" data-galaxy-shape={appearance.kind}>
                  {celestialDust(appearance.kind, appearance.seed).map((dust, i) => (
                    <circle
                      key={i}
                      cx={(dust.x - 60) * 1.4}
                      cy={(dust.y - 38) * 1.4}
                      r={dust.radius}
                      opacity={dust.opacity}
                    />
                  ))}
                  <circle r="3" fill="#f6e8c8" />
                </g>
                <text textAnchor="middle" y="59" className={styles.galaxyLabel}>
                  {galaxy.title.length > 20 ? galaxy.title.slice(0, 20) + "…" : galaxy.title}
                </text>
                <text textAnchor="middle" y="78" className={styles.galaxyCount}>
                  {galaxy.count}개의 글
                </text>
              </g>
            </a>
          );
        })}
      </svg>
      <p className={styles.hint}>은하를 골라 들어가세요. 점선은 은하 사이의 탐색 경로입니다.</p>
    </nav>
  );
}
