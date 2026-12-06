import { PublicLink } from "../public-link";
import { readingPaths } from "../reading-paths/server";
import styles from "./catalogue.module.css";

export async function LibrarySeries() {
  const result = await readingPaths();
  if (result.kind !== "ok")
    return (
      <section aria-label="시리즈">
        <h2>시리즈</h2>
        <p role="status">시리즈를 불러오지 못했습니다. 개별 글은 위 목록에서 읽을 수 있습니다.</p>
      </section>
    );
  if (!result.data.items.length) return null;
  return (
    <section aria-labelledby="library-series" className={styles.series}>
      <div>
        <h2 id="library-series">시리즈로 읽기</h2>
        <PublicLink href="/reading-paths">모든 시리즈 보기 →</PublicLink>
      </div>
      <ul>
        {[...result.data.items]
          .sort((a, b) => b.steps.length - a.steps.length)
          .slice(0, 4)
          .map((path) => (
            <li key={path.slug}>
              <PublicLink href={`/reading-paths/${path.slug}`}>
                <span>{path.title}</span>
                <small>{path.steps.length}편 · 전체 목차 →</small>
              </PublicLink>
            </li>
          ))}
      </ul>
    </section>
  );
}
