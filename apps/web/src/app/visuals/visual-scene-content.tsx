"use client";
import Link from "next/link";
import { MotionPlayer } from "../../components/visual-motion/motion-player";
import { VisualDownloadButtons } from "./visual-download-buttons";
import type { VisualSceneView } from "./visual-types";
import styles from "./visuals.module.css";
export function VisualSceneContent({
  scene,
  inline = false,
  visualSlug,
  scrollProgress,
}: {
  scene: VisualSceneView;
  inline?: boolean;
  visualSlug?: string;
  scrollProgress?: number;
}) {
  return (
    <div>
      <figure className={styles.figure}>
        <div className={styles.scenePlayer}>
          <MotionPlayer
            key={scene.imageUrl}
            motion={scene.motion}
            interactions={scene.interactions}
            plots={scene.plots}
            simulations={scene.simulations}
            simulationRunBase={
              scene.imageUrl.startsWith("/api/public/visuals/")
                ? scene.imageUrl.replace(/\/export\.svg$/, "/simulations")
                : undefined
            }
            zoomable
            viewportHeight={scene.contentHeight ?? 1920}
            scrollProgress={scrollProgress}
          >
            {/* Application-owned SVG remains a non-executable same-origin image. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={scene.imageUrl}
              width={1080}
              height={1920}
              alt={scene.caption}
              loading="lazy"
            />
          </MotionPlayer>
        </div>
      </figure>
      <div className={styles.sceneTools}>
        <details>
          <summary>글로 읽기</summary>
          <p className={styles.transcript}>{scene.transcript}</p>
        </details>
        {inline && visualSlug ? (
          <Link href={"/visuals/" + visualSlug} className={styles.detailLink}>
            그림 상세 ↗
          </Link>
        ) : (
          <VisualDownloadButtons svgUrl={scene.imageUrl} compact />
        )}
      </div>
    </div>
  );
}
