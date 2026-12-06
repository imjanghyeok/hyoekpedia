package com.imjanghyeog.knowledgeos.visual.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;
import java.util.List;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.imjanghyeog.knowledgeos.visual.domain.VisualEffect;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import org.junit.jupiter.api.Test;

class EffectRendererTests {
    private static EffectRenderer.Frame frame(VisualEffect effect, double progress) {
        return EffectRenderer.frame(EffectRenderer.project(effect), progress, null);
    }

    private static VisualEffect copy(
            VisualEffect e,
            String title,
            VisualEffect.PathConfig path,
            VisualEffect.SpaceConfig space) {
        return new VisualEffect(
                e.id(),
                e.kind(),
                e.x(),
                e.y(),
                e.width(),
                e.height(),
                title,
                e.locked(),
                e.hidden(),
                e.interpolation(),
                e.parallax(),
                e.keyframes(),
                path,
                e.morph(),
                e.particles(),
                e.typography(),
                e.lines(),
                e.compare(),
                space,
                e.playground());
    }

    @Test
    void everyEffectHasFiniteDeterministicGeometryAndEscapedStaticOutputWithoutPrivateIdentity() {
        for (var kind : VisualEffect.Kind.values()) {
            var original = EffectFixtures.effect(kind);
            var effect =
                    copy(
                            original,
                            "<script>한글 & Latin</script>",
                            original.path(),
                            original.space());
            for (double progress : new double[] {0, 0.2, 0.5, 0.9, 1}) {
                var calculated = frame(effect, progress);
                assertThat(calculated).isEqualTo(frame(effect, progress));
                for (var item : calculated.primitives()) {
                    assertThat(item.opacity()).isBetween(0.0, 1.0);
                    for (var p : item.points()) {
                        assertThat(p.x()).isFinite();
                        assertThat(p.y()).isFinite();
                    }
                }
            }
            var preview = EffectRenderer.preview(effect, 8000);
            assertThat(preview.svg()).contains("&lt;script&gt;", "&amp;");
            assertThat(preview.svg()).doesNotContain("<script>", effect.id(), "onload=", "href=");
        }
    }

    @Test
    void pathDrawUsesScreenArcLengthRatherThanVertexIndexOrNormalizedDistance() {
        var e = EffectFixtures.effect(VisualEffect.Kind.PATH_DRAW);
        var path =
                new VisualEffect.PathConfig(
                        List.of(
                                new VisualEffect.Point(0.0, 0.0),
                                new VisualEffect.Point(1.0, 0.0),
                                new VisualEffect.Point(1.0, 1.0)),
                        VisualEffect.Color.CYAN);
        var effect = copy(e, e.title(), path, null);
        var half = frame(effect, 0.5).primitives().getLast().points().getLast();
        assertThat(half.x()).isCloseTo(764, within(1e-6));
        assertThat(half.y()).isEqualTo(96);
        var end = frame(effect, 1).primitives().getLast().points().getLast();
        assertThat(end).isEqualTo(new EffectRenderer.XY(976, 624));
    }

    @Test
    void circlesRemainCircularAndMorphReachesTheAuthoredRectangle() {
        var effect = EffectFixtures.effect(VisualEffect.Kind.MORPH);
        var circle = frame(effect, 0).primitives().getFirst().points();
        for (var p : circle) {
            assertThat(Math.hypot(p.x() - 500, p.y() - 360)).isCloseTo(211.2, within(1e-6));
        }
        var rectangle = frame(effect, 1).primitives().getFirst().points();
        assertThat(rectangle.stream().mapToDouble(EffectRenderer.XY::x).min().orElseThrow())
                .isCloseTo(214.4, within(1e-6));
        assertThat(rectangle.stream().mapToDouble(EffectRenderer.XY::x).max().orElseThrow())
                .isCloseTo(785.6, within(1e-6));
        for (var shape : VisualEffect.Shape.values()) {
            for (var p : EffectRenderer.contour(shape, 0, 0, 100, 30)) {
                assertThat(p.x()).isBetween(-100.00001, 100.00001);
                assertThat(p.y()).isBetween(-30.00001, 30.00001);
            }
        }
    }

    @Test
    void particlesTextTerminalHighlightAndWipeRepresentRealProgressAndReadableStates() {
        var particle =
                frame(EffectFixtures.effect(VisualEffect.Kind.PARTICLES), 0.5)
                        .primitives()
                        .getLast();
        assertThat(
                        particle.points().stream()
                                .mapToDouble(EffectRenderer.XY::x)
                                .average()
                                .orElseThrow())
                .isCloseTo(500, within(1e-6));
        assertThat(
                        particle.points().stream()
                                .mapToDouble(EffectRenderer.XY::y)
                                .average()
                                .orElseThrow())
                .isCloseTo(360, within(1e-6));
        assertThat(
                        frame(EffectFixtures.effect(VisualEffect.Kind.KINETIC_TEXT), 0.5)
                                .primitives()
                                .getFirst()
                                .color())
                .isEqualTo("#f1c875");
        var terminal = EffectFixtures.effect(VisualEffect.Kind.TERMINAL);
        assertThat(frame(terminal, 0).primitives()).isEmpty();
        assertThat(frame(terminal, 0.5).primitives()).hasSize(1);
        assertThat(frame(terminal, 1).primitives()).hasSize(2);
        var highlight = frame(EffectFixtures.effect(VisualEffect.Kind.CODE_HIGHLIGHT), 0.5);
        assertThat(
                        highlight.primitives().stream()
                                .filter(p -> p.color().equals("#33445c"))
                                .toList())
                .hasSize(1);
        var wipe = frame(EffectFixtures.effect(VisualEffect.Kind.BEFORE_AFTER), 0.25);
        var before =
                wipe.primitives().stream()
                        .filter(p -> p.text().equals("Before"))
                        .findFirst()
                        .orElseThrow();
        var after =
                wipe.primitives().stream()
                        .filter(p -> p.text().equals("After"))
                        .findFirst()
                        .orElseThrow();
        assertThat(before.clipLeft()).isEqualTo(262);
        assertThat(after.clipRight()).isEqualTo(262);
    }

    @Test
    void spaceHasSixActualCubeFacesDepthOrderRotationAndSeparationWithoutMutatingTheModel() {
        var effect = EffectFixtures.effect(VisualEffect.Kind.SCENE_3D);
        var projected = EffectRenderer.project(effect);
        var front = EffectRenderer.frame(projected, 0.5, new VisualEffect.Camera(0.0, 0.0, 1.0));
        assertThat(front.primitives().stream().filter(p -> p.kind().equals("POLYGON")).toList())
                .hasSize(6);
        var rotated =
                EffectRenderer.frame(projected, 0.5, new VisualEffect.Camera(60.0, 40.0, 1.0));
        assertThat(rotated.primitives()).isNotEqualTo(front.primitives());
        var config = effect.space();
        var exploded =
                copy(
                        effect,
                        effect.title(),
                        null,
                        new VisualEffect.SpaceConfig(
                                VisualEffect.Mode.EXPLODE,
                                config.objects(),
                                new VisualEffect.Camera(0.0, 0.0, 1.0),
                                new VisualEffect.Camera(0.0, 0.0, 1.0)));
        assertThat(frame(exploded, 0).primitives()).isNotEqualTo(frame(exploded, 1).primitives());
        var iso =
                copy(
                        effect,
                        effect.title(),
                        null,
                        new VisualEffect.SpaceConfig(
                                VisualEffect.Mode.ISOMETRIC,
                                config.objects(),
                                config.from(),
                                config.to()));
        assertThat(frame(iso, 0)).isNotEqualTo(frame(iso, 1));
        assertThat(frame(iso, 0).primitives()).isEqualTo(frame(iso, 1).primitives());
        assertThat(effect.space().from().yaw()).isEqualTo(-35);
        assertThat(EffectRenderer.preview(effect, 8000).svg())
                .contains("rx=\"4\" fill=\"#0b1220\"");
    }

    @Test
    void rejectsUnknownExecutableFieldsFractionalTimesOrdinalEnumsAndUnboundedOrAmbiguousInputs()
            throws Exception {
        var mapper = new ObjectMapper();
        assertThatThrownBy(
                        () ->
                                mapper.readValue(
                                        "1",
                                        com.imjanghyeog.knowledgeos.visual.domain.VisualScene
                                                .PlaybackDrive.class))
                .isInstanceOf(com.fasterxml.jackson.core.JsonProcessingException.class);
        var effect = EffectFixtures.effect(VisualEffect.Kind.MORPH);
        var json = mapper.valueToTree(effect);
        ((com.fasterxml.jackson.databind.node.ObjectNode) json).put("script", "fetch('private')");
        var executable = json;
        assertThatThrownBy(() -> mapper.treeToValue(executable, VisualEffect.class))
                .isInstanceOf(Exception.class);
        json = mapper.valueToTree(effect);
        ((com.fasterxml.jackson.databind.node.ObjectNode) json).put("kind", 1);
        var ordinal = json;
        assertThatThrownBy(() -> mapper.treeToValue(ordinal, VisualEffect.class))
                .isInstanceOf(Exception.class);
        assertThatThrownBy(() -> new VisualEffect.Keyframe(0.5, 0.0))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> new VisualEffect.Point(Double.NaN, 0.0))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> new VisualEffect.Camera(181.0, 0.0, 1.0))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                new VisualEffect.PathConfig(
                                        List.of(
                                                new VisualEffect.Point(0.0, 0.0),
                                                new VisualEffect.Point(0.0, 0.0)),
                                        VisualEffect.Color.CYAN))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                copy(
                                        effect,
                                        effect.title(),
                                        EffectFixtures.effect(VisualEffect.Kind.PATH_DRAW).path(),
                                        null))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                new VisualEffect.ParticlesConfig(
                                        java.util.Collections.nCopies(
                                                33,
                                                new VisualEffect.Particle(
                                                        new VisualEffect.Point(0.0, 0.0),
                                                        new VisualEffect.Point(1.0, 1.0),
                                                        0.0,
                                                        1.0,
                                                        VisualEffect.Color.CYAN))))
                .isInstanceOf(VisualExplanationException.class);
    }

    @Test
    void playgroundSourceIsStrictPlainBoundedTextAndStaticRenderingNeverExecutesIt()
            throws Exception {
        var mapper = new ObjectMapper();
        for (String json :
                List.of(
                        "{\"source\":1}",
                        "{\"source\":null}",
                        "{\"source\":\"1\",\"url\":\"private\"}",
                        "{\"source\":\" \"}")) {
            assertThatThrownBy(() -> mapper.readValue(json, VisualEffect.PlaygroundConfig.class))
                    .isInstanceOf(Exception.class);
        }
        for (String source :
                List.of("x".repeat(4097), Character.toString(0), Character.toString(0xd800))) {
            assertThatThrownBy(() -> new VisualEffect.PlaygroundConfig(source))
                    .isInstanceOf(VisualExplanationException.class);
        }
        var original = EffectFixtures.effect(VisualEffect.Kind.PLAYGROUND);
        var e =
                new VisualEffect(
                        original.id(),
                        original.kind(),
                        original.x(),
                        original.y(),
                        original.width(),
                        original.height(),
                        original.title(),
                        false,
                        false,
                        original.interpolation(),
                        original.parallax(),
                        original.keyframes(),
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        new VisualEffect.PlaygroundConfig(
                                "console.log('<script>alert(1)</script>');\n" + "x".repeat(1000)));
        String svg = EffectRenderer.preview(e, 0).svg();
        assertThat(svg).contains("&lt;script&gt;", "monospace", "text-anchor=\"start\"");
        assertThat(svg).doesNotContain("<script>", "foreignObject", original.id());
        assertThat(frame(e, 0).primitives()).isEqualTo(frame(e, 1).primitives());
    }
}
