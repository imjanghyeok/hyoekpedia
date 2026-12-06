package com.imjanghyeog.knowledgeos.visual.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.imjanghyeog.knowledgeos.visual.application.SafeVisualMotion;
import org.junit.jupiter.api.Test;

class VisualMotionTests {
    private VisualScene scene(List<VisualAnimation> animations, boolean hidden) {
        return new VisualScene(
                "SECRET_SCENE",
                1080,
                1920,
                5000,
                List.of(
                        new VisualElement(
                                "SECRET_FROM",
                                VisualElementType.SERVER,
                                "Visible",
                                100,
                                100,
                                200,
                                200,
                                0,
                                false,
                                false),
                        new VisualElement(
                                "SECRET_TO",
                                VisualElementType.SERVER,
                                "Hidden secret",
                                600,
                                100,
                                200,
                                200,
                                0,
                                false,
                                hidden)),
                List.of(new VisualConnection("SECRET_EDGE", "SECRET_FROM", "SECRET_TO")),
                animations);
    }

    @Test
    void readsLegacySixFieldAnimationWithBoundedDefaults() throws Exception {
        var animation =
                new ObjectMapper()
                        .readValue(
                                """
                {"id":"animation","targetType":"CONNECTION","targetId":"SECRET_EDGE","property":"CONNECTION_PROGRESS","startMillis":0,"durationMillis":1000}
                """,
                                VisualAnimation.class);
        assertThat(animation.easing()).isEqualTo("LINEAR");
        assertThat(animation.repeatCount()).isEqualTo(1);
        assertThat(animation.size()).isEqualTo(12);
        assertThat(animation.playable()).isFalse();
        // A formerly permitted fast cue/long scene must remain readable without automatic playback.
        var legacy =
                new VisualAnimation(
                        "legacy",
                        VisualAnimationTargetType.ELEMENT,
                        "SECRET_FROM",
                        VisualAnimationProperty.CONNECTION_PROGRESS,
                        0,
                        100);
        var original = scene(List.of(legacy), false);
        var longScene =
                new VisualScene(
                        original.id(),
                        1080,
                        1920,
                        120000,
                        original.elements(),
                        original.connections(),
                        original.animations());
        assertThat(new VisualExplanationProject(1, UUID.randomUUID(), List.of(longScene)).scenes())
                .hasSize(1);
        assertThat(SafeVisualMotion.project(longScene)).isNull();
    }

    @Test
    void rejectsUnsafeOptionsMismatchedTargetsAndRepeatOverrun() {
        assertThatThrownBy(
                        () ->
                                new VisualAnimation(
                                        "a",
                                        VisualAnimationTargetType.CONNECTION,
                                        "SECRET_EDGE",
                                        VisualAnimationProperty.CONNECTION_PROGRESS,
                                        0,
                                        1000,
                                        "url(javascript:)",
                                        null,
                                        null,
                                        null,
                                        null))
                .isInstanceOf(VisualExplanationException.class);
        var overrun =
                new VisualAnimation(
                        "a",
                        VisualAnimationTargetType.CONNECTION,
                        "SECRET_EDGE",
                        VisualAnimationProperty.CONNECTION_PROGRESS,
                        0,
                        1000,
                        null,
                        null,
                        6,
                        null,
                        null);
        assertThatThrownBy(
                        () ->
                                new VisualExplanationProject(
                                        1,
                                        UUID.randomUUID(),
                                        List.of(scene(List.of(overrun), false))))
                .isInstanceOf(VisualExplanationException.class);
        var mismatch =
                new VisualAnimation(
                        "a",
                        VisualAnimationTargetType.ELEMENT,
                        "SECRET_FROM",
                        VisualAnimationProperty.CONNECTION_PROGRESS,
                        0,
                        1000,
                        null,
                        null,
                        null,
                        null,
                        null);
        assertThatThrownBy(
                        () ->
                                new VisualExplanationProject(
                                        1,
                                        UUID.randomUUID(),
                                        List.of(scene(List.of(mismatch), false))))
                .isInstanceOf(VisualExplanationException.class);
    }

    @Test
    void emitsCoordinatesAndTimingOnlyAndOmitsHiddenEndpoints() throws Exception {
        var animation =
                new VisualAnimation(
                        "SECRET_ANIMATION",
                        VisualAnimationTargetType.CONNECTION,
                        "SECRET_EDGE",
                        VisualAnimationProperty.CONNECTION_PROGRESS,
                        500,
                        1000,
                        null,
                        null,
                        null,
                        null,
                        null);
        var projection = SafeVisualMotion.project(scene(List.of(animation), false));
        var cue = projection.cues().getFirst();
        assertThat(cue.x1()).isEqualTo(304);
        assertThat(cue.x2()).isEqualTo(592);
        assertThat(new ObjectMapper().writeValueAsString(projection))
                .doesNotContain("SECRET", "Hidden secret", "targetId");
        assertThat(SafeVisualMotion.project(scene(List.of(animation), true))).isNull();
    }

    private VisualGraphic stack(double capacity, List<VisualGraphic.Keyframe> frames) {
        return new VisualGraphic(
                "stack",
                VisualGraphic.Kind.STACK,
                60,
                300,
                390,
                330,
                "Top",
                "",
                capacity,
                "CYAN",
                false,
                frames,
                "LINEAR",
                "HORIZONTAL");
    }

    @Test
    void stackHoldsDiscreteEntriesUntilTheirAuthoredChange() {
        var graphic =
                stack(
                        2,
                        List.of(
                                new VisualGraphic.Keyframe(0, 1, "("),
                                new VisualGraphic.Keyframe(4000, 2, "[\n("),
                                new VisualGraphic.Keyframe(8000, 0, "")));
        assertThat(graphic.frameAt(3999).value()).isEqualTo(1);
        assertThat(graphic.frameAt(4000).text()).isEqualTo("[\n(");
        assertThat(graphic.frameAt(7999).value()).isEqualTo(2);
        assertThat(graphic.frameAt(8000).text()).isEmpty();
    }

    @Test
    void rejectsFractionalStacksMissingEntriesBlankSlotsAndRapidChanges() {
        for (var frames :
                List.of(
                        List.of(new VisualGraphic.Keyframe(0, 1.5, "A")),
                        List.of(new VisualGraphic.Keyframe(0, 2, "A")),
                        List.of(new VisualGraphic.Keyframe(0, 2, "A\n ")),
                        List.of(new VisualGraphic.Keyframe(0, 0, "A")),
                        List.of(
                                new VisualGraphic.Keyframe(0, 1, "A"),
                                new VisualGraphic.Keyframe(499, 2, "B\nA")))) {
            assertThatThrownBy(() -> stack(2, frames))
                    .isInstanceOf(VisualExplanationException.class);
        }
        assertThatThrownBy(() -> stack(2.5, List.of(new VisualGraphic.Keyframe(0, 1, "A"))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> stack(21, List.of(new VisualGraphic.Keyframe(0, 1, "A"))))
                .isInstanceOf(VisualExplanationException.class);
    }
}
