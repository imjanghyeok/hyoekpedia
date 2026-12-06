package com.imjanghyeog.knowledgeos.visual.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import java.util.List;
import com.imjanghyeog.knowledgeos.visual.domain.VisualAnimation;
import com.imjanghyeog.knowledgeos.visual.domain.VisualAnimationProperty;
import com.imjanghyeog.knowledgeos.visual.domain.VisualAnimationTargetType;
import com.imjanghyeog.knowledgeos.visual.domain.VisualConnection;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElement;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElementType;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import com.imjanghyeog.knowledgeos.visual.domain.VisualGraphic;
import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;
import org.junit.jupiter.api.Test;

class VisualFrameRendererTests {
    private final SafeVisualSvgRenderer renderer = new SafeVisualSvgRenderer();

    @Test
    void reversedEasedRepeatedCueUsesExactReaderMathAndStopsAtItsEnd() {
        var cue =
                new VisualAnimation(
                        "private",
                        VisualAnimationTargetType.CONNECTION,
                        "edge",
                        VisualAnimationProperty.CONNECTION_PROGRESS,
                        100,
                        1000,
                        "EASE_IN_OUT",
                        "REVERSE",
                        2,
                        "CYAN",
                        12);
        int[] points = {10, 20, 110, 220};
        var frame = VisualCueFrameRenderer.frame(cue, 350, points);
        assertThat(frame.x()).isEqualTo(94.375);
        assertThat(frame.y()).isEqualTo(188.75);
        assertThat(frame.opacity()).isEqualTo(0.2 + 0.8 * Math.sin(Math.PI * 0.25));
        assertThat(VisualCueFrameRenderer.frame(cue, 1350, points)).isEqualTo(frame);
        assertThat(VisualCueFrameRenderer.frame(cue, 99, points)).isNull();
        assertThat(VisualCueFrameRenderer.frame(cue, 2100, points)).isNull();
    }

    @Test
    void frameChangesSavedValuesAndCueButNeverChangesStaticReferenceOrIncludesHiddenSource() {
        var start =
                new VisualElement(
                        "private-start",
                        VisualElementType.SEMANTIC_NODE,
                        "시작",
                        60,
                        40,
                        240,
                        120,
                        0,
                        false,
                        false);
        var end =
                new VisualElement(
                        "private-end",
                        VisualElementType.SEMANTIC_NODE,
                        "도착",
                        700,
                        40,
                        240,
                        120,
                        1,
                        false,
                        false);
        var hidden =
                new VisualElement(
                        "private-hidden",
                        VisualElementType.TEXT,
                        "SECRET",
                        60,
                        600,
                        400,
                        100,
                        2,
                        false,
                        true);
        var edge = new VisualConnection("private-edge", start.id(), end.id());
        var animation =
                new VisualAnimation(
                        "private-animation",
                        VisualAnimationTargetType.CONNECTION,
                        edge.id(),
                        VisualAnimationProperty.CONNECTION_PROGRESS,
                        0,
                        1000,
                        "LINEAR",
                        "FORWARD",
                        1,
                        "CYAN",
                        12);
        var graphic =
                new VisualGraphic(
                        "private-graphic",
                        VisualGraphic.Kind.COUNTER,
                        60,
                        300,
                        600,
                        240,
                        "값",
                        "",
                        100,
                        "CYAN",
                        false,
                        List.of(
                                new VisualGraphic.Keyframe(0, 0, ""),
                                new VisualGraphic.Keyframe(1000, 100, "")),
                        "LINEAR",
                        "HORIZONTAL");
        var scene =
                new VisualScene(
                        "private-scene",
                        1080,
                        1920,
                        1000,
                        List.of(start, end, hidden),
                        List.of(edge),
                        List.of(animation),
                        List.of(graphic));
        String reference = renderer.render(scene);
        String zero = renderer.renderFrame(scene, 0),
                middle = renderer.renderFrame(scene, 500),
                last = renderer.renderFrame(scene, 1000);
        assertThat(middle).contains(">50 </tspan>", "translate(498.0 100.0)");
        assertThat(zero).contains(">0 </tspan>").isNotEqualTo(middle);
        assertThat(last).contains(">100 </tspan>").doesNotContain("<circle r=");
        for (String svg : List.of(zero, middle, last)) {
            assertThat(svg)
                    .doesNotContain("private-", "SECRET", "href=", "<script", "foreignObject");
        }
        assertThat(renderer.render(scene)).isEqualTo(reference);
        assertThatThrownBy(() -> renderer.renderFrame(scene, -1))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> renderer.renderFrame(scene, 1001))
                .isInstanceOf(VisualExplanationException.class);
    }
}
