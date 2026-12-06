import { PublicLink } from "../public-link";
import { selectedReadingPath } from "./selected-reading-path";
import { documentPaths } from "./server";
import styles from "../knowledge/knowledge.module.css";

export async function ReadingPathContext({
  articleSlug,
  selectedPath,
}: {
  articleSlug: string;
  selectedPath?: string;
}) {
  const result = await documentPaths(articleSlug);
  if (result.kind === "not-found") return null;
  if (result.kind !== "ok")
    return (
      <p role="status" className={styles.connections}>
        읽기 경로 연결을 잠시 불러올 수 없습니다.
      </p>
    );
  const paths = result.data;
  if (!paths.length) return null;
  const selection = selectedReadingPath(paths, articleSlug, selectedPath);
  const selected = selection?.path;
  const position = selection?.position ?? -1;
  const choices = paths.filter((item) => item.slug !== selected?.slug);
  return (
    <nav aria-label="현재 글의 읽기 경로" className={styles.connections}>
      <h2>읽기 경로</h2>
      {selected ? (
        <>
          <p className={styles.pathSummary}>
            <PublicLink href={`/reading-paths/${selected.slug}`}>{selected.title}</PublicLink>
            <span className={styles.pathProgress}>
              {position + 1} / {selected.steps.length} 단계
            </span>
          </p>
          <ul className={styles.connectionList}>
            {position > 0 && (
              <li>
                <PublicLink
                  className={styles.connectionLink}
                  href={`/knowledge/${selected.steps[position - 1].slug}?readingPath=${selected.slug}`}
                >
                  <span className={styles.connectionNumber} aria-hidden="true">
                    {String(position).padStart(2, "0")}
                  </span>
                  <span className={styles.connectionText}>
                    <span className={styles.connectionTitle}>
                      이전: {selected.steps[position - 1].title}
                    </span>
                  </span>
                  <span className={styles.connectionArrow} aria-hidden="true">
                    ←
                  </span>
                </PublicLink>
              </li>
            )}
            {position + 1 < selected.steps.length && (
              <li>
                <PublicLink
                  className={styles.connectionLink}
                  href={`/knowledge/${selected.steps[position + 1].slug}?readingPath=${selected.slug}`}
                >
                  <span className={styles.connectionNumber} aria-hidden="true">
                    {String(position + 2).padStart(2, "0")}
                  </span>
                  <span className={styles.connectionText}>
                    <span className={styles.connectionTitle}>
                      다음: {selected.steps[position + 1].title}
                    </span>
                  </span>
                  <span className={styles.connectionArrow} aria-hidden="true">
                    →
                  </span>
                </PublicLink>
              </li>
            )}
          </ul>
        </>
      ) : (
        <p className={styles.pathSummary}>이 글을 읽을 경로를 선택하세요.</p>
      )}
      {choices.length > 0 && (
        <ul className={styles.connectionList}>
          {choices.map((item) => (
            <li key={item.slug}>
              <PublicLink
                className={styles.connectionLink}
                href={`/knowledge/${articleSlug}?readingPath=${item.slug}`}
              >
                <span className={styles.connectionNumber} aria-hidden="true">
                  {item.steps.length}편
                </span>
                <span className={styles.connectionText}>
                  <span className={styles.connectionTitle}>{item.title}</span>
                </span>
                <span className={styles.connectionArrow} aria-hidden="true">
                  ↗
                </span>
              </PublicLink>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}

export async function ReadingPathOverview({ articleSlug }: { articleSlug: string }) {
  const result = await documentPaths(articleSlug);
  if (result.kind === "not-found") return null;
  if (result.kind !== "ok") return <p role="status">시리즈 정보를 불러오지 못했습니다.</p>;
  const memberships = result.data.flatMap((path) => {
    const position = path.steps.findIndex((step) => step.slug === articleSlug);
    return position < 0 ? [] : [{ path, position }];
  });
  if (!memberships.length) return null;
  return (
    <nav aria-label="이 글의 시리즈" className={styles.seriesOverview}>
      {memberships.map(({ path, position }) => (
        <p key={path.slug}>
          <PublicLink href={`/reading-paths/${path.slug}`}>{path.title}</PublicLink>
          <span>
            {position + 1} / {path.steps.length}편
          </span>
        </p>
      ))}
    </nav>
  );
}
