import { StepSequence } from "../../components/visual-motion/step-sequence";
import { VisualSceneContent } from "./visual-scene-content";
import { ScrollStory } from "./scroll-story";
import type { VisualSceneView } from "./visual-types";
import styles from "./visuals.module.css";
export function VisualScenes({
  scenes,
  inline = false,
  visualSlug,
}: {
  scenes: VisualSceneView[];
  inline?: boolean;
  visualSlug?: string;
}) {
  const fallback = (
    <StepSequence
      key={scenes.map((s) => s.imageUrl).join(":")}
      captions={scenes.map((s) => s.caption)}
      listClassName={styles.scenes + " " + (inline ? styles.inline : "")}
    >
      {scenes.map((scene) => (
        <VisualSceneContent
          key={scene.position}
          scene={scene}
          inline={inline}
          visualSlug={visualSlug}
        />
      ))}
    </StepSequence>
  );
  return scenes.length > 1 && scenes.every((s) => s.motion?.playbackDrive === "SCROLL") ? (
    <ScrollStory
      key={scenes.map((s) => s.imageUrl).join(":")}
      scenes={scenes}
      inline={inline}
      visualSlug={visualSlug}
      fallback={fallback}
    />
  ) : (
    fallback
  );
}
