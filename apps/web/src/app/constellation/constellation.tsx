import { PublicLink as Link } from "../public-link";
import { getPublicKnowledgeGraph } from "@/lib/public-server";
import { universeConnections } from "./universe-connections";
import { layoutUniverse } from "./graph-layout";
import { projectPoint } from "./graph-types";
import { SkyClient } from "./sky-client";
import styles from "./constellation.module.css";
import { GalaxyMap } from "./galaxy-map";
import { skyHref, type SkySelection } from "./observation-query";

export async function Constellation({ selection }: { selection: SkySelection }) {
  const { error } = selection;
  const result = await getPublicKnowledgeGraph(error ? { overview: true } : selection);
  const sky = result.kind === "ok" ? result.data : null;
  const graph = sky ? { ...sky, page: 0, size: 250, totalPages: sky.galaxies.length } : null;
  const overview = sky && !sky.selectedGalaxy;
  const destinations = sky ? [...new Set(sky.crossings.map((c) => c.galaxy))] : [];
  const { positions, groups } = graph ? layoutUniverse(graph) : { positions: [], groups: [] };
  const index = new Map(graph?.nodes.map((node, i) => [node.slug, i]) || []);
  const compactEdges =
    graph?.edges.flatMap((edge) => {
      const a = index.get(edge.source),
        b = index.get(edge.target);
      return a !== undefined && b !== undefined ? [{ a, b, kind: edge.kind }] : [];
    }) || [];
  const points = positions.map((p) => projectPoint(p));
  const { backbone } = universeConnections({ positions, groups, edges: compactEdges });
  const path = (kind: "RELATED" | "PREREQUISITE") =>
    compactEdges
      .flatMap((edge, i) => {
        if (edge.kind !== kind || (!backbone.has(i) && edge.a !== 0 && edge.b !== 0)) return [];
        const a = points[edge.a],
          b = points[edge.b];
        return [`M${a.x.toFixed(1)},${a.y.toFixed(1)}L${b.x.toFixed(1)},${b.y.toFixed(1)}`];
      })
      .join(" ");
  return (
    <section className={styles.sky} aria-labelledby="sky-title">
      <div className={styles.composition}>
        <header className={styles.heading}>
          <div>
            <p className={styles.eyebrow}>HYEOKPEDIA / KNOWLEDGE OBSERVATORY</p>
            <h1 id="sky-title">연결된 지식을 관측하다.</h1>
            <p className={styles.description}>
              Journal에 담은 경험을 따라 읽어보세요. 개념과 용어는 아래 오늘의 단어에서 만날 수
              있어요.
            </p>
          </div>
          {graph && (
            <p className={styles.count}>
              {graph.totalElements}개의 공개 Journal 글
              {sky?.selectedGalaxy
                ? ` · 이 은하 ${graph.nodes.length}개`
                : ` · ${sky?.galaxies.length}개의 은하`}
            </p>
          )}
          {sky?.selectedGalaxy && (
            <Link className={styles.browse} href={skyHref()}>
              전체 하늘로
            </Link>
          )}
          {(error || sky?.selectionMissing) && (
            <p role="status" className={styles.hint}>
              전체 하늘에서 은하를 다시 골라 주세요.
            </p>
          )}
          <Link className={styles.browse} href="#from-library">
            글 목록으로 ↓
          </Link>
          {sky?.selectedGalaxy && destinations.length > 0 && (
            <nav aria-label="이 은하와 연결된 다른 은하" className={styles.crossings}>
              <span>연결을 따라 다른 은하로</span>
              {destinations.map((root) => {
                const target = sky.galaxies.find((g) => g.root === root)!;
                return (
                  <Link key={root} href={skyHref(root)}>
                    {target.title} · {target.count}개
                  </Link>
                );
              })}
            </nav>
          )}
        </header>
        {overview && sky.galaxies.length > 0 ? (
          <GalaxyMap sky={sky} />
        ) : graph && graph.nodes.length > 0 ? (
          <SkyClient
            key={`${sky?.selectedGalaxy}:${graph.nodes.map((node) => node.slug).join(",")}`}
            scene={{ ...graph, edges: compactEdges, positions, groups }}
          >
            <svg
              viewBox="-300 -300 600 600"
              width="100%"
              height="100%"
              role="img"
              aria-label="공개 지식의 우주"
            >
              <path
                data-knowledge-edges
                d={path("RELATED")}
                fill="none"
                stroke="#8da9bb55"
                strokeWidth=".65"
              />
              <path
                data-knowledge-edges
                d={path("PREREQUISITE")}
                fill="none"
                stroke="#b5b0cd65"
                strokeWidth=".65"
                strokeDasharray="3 5"
              />
              {points.map((p, i) => (
                <circle
                  data-star
                  key={graph.nodes[i].slug}
                  cx={p.x}
                  cy={p.y}
                  r={i === 0 ? 4 : 2}
                  fill={i === 0 ? "#f7ead0" : "#cadbe0"}
                />
              ))}
            </svg>
          </SkyClient>
        ) : (
          <div className={styles.fallback}>
            {graph
              ? "아직 이 관측 영역에 공개 글이 없습니다."
              : error
                ? "관측 조건을 수정하면 별자리를 다시 볼 수 있습니다."
                : "별자리를 불러오지 못했습니다. 아래 목록에서 글을 읽을 수 있습니다."}
          </div>
        )}
      </div>
    </section>
  );
}
