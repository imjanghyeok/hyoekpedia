package com.imjanghyeog.knowledgeos.visual.application;

import java.util.List;
import com.imjanghyeog.knowledgeos.visual.domain.VisualEffect;

public final class EffectFixtures {
    private EffectFixtures() {}

    public static VisualEffect effect(VisualEffect.Kind kind) {
        var cyan = VisualEffect.Color.CYAN;
        var point = new VisualEffect.Point(0.2, 0.3);
        var mark = new VisualEffect.Mark("Before", VisualEffect.Shape.RECT, cyan, point, 0.6, 0.5);
        return new VisualEffect(
                "PRIVATE_EFFECT_" + kind,
                kind,
                40,
                160,
                1000,
                640,
                "Synthetic " + kind,
                false,
                false,
                VisualEffect.Interpolation.LINEAR,
                0.0,
                List.of(
                        new VisualEffect.Keyframe(0.0, 0.0),
                        new VisualEffect.Keyframe(8000.0, 1.0)),
                kind == VisualEffect.Kind.PATH_DRAW
                        ? new VisualEffect.PathConfig(
                                List.of(
                                        new VisualEffect.Point(0.1, 0.6),
                                                new VisualEffect.Point(0.35, 0.3),
                                        new VisualEffect.Point(0.6, 0.6),
                                                new VisualEffect.Point(0.9, 0.3)),
                                cyan)
                        : null,
                kind == VisualEffect.Kind.MORPH
                        ? new VisualEffect.MorphConfig(
                                VisualEffect.Shape.CIRCLE,
                                VisualEffect.Shape.RECT,
                                VisualEffect.Color.PURPLE)
                        : null,
                kind == VisualEffect.Kind.PARTICLES
                        ? new VisualEffect.ParticlesConfig(
                                List.of(
                                        new VisualEffect.Particle(
                                                point,
                                                new VisualEffect.Point(0.8, 0.7),
                                                0.0,
                                                1.0,
                                                cyan)))
                        : null,
                kind == VisualEffect.Kind.KINETIC_TEXT
                        ? new VisualEffect.TypographyConfig(
                                List.of(
                                        new VisualEffect.TextMove(
                                                "Change",
                                                point,
                                                new VisualEffect.Point(0.7, 0.5),
                                                0.0,
                                                1.0,
                                                VisualEffect.Color.GOLD)))
                        : null,
                kind == VisualEffect.Kind.TERMINAL || kind == VisualEffect.Kind.CODE_HIGHLIGHT
                        ? new VisualEffect.LinesConfig(List.of("const n = 1;", "console.log(n);"))
                        : null,
                kind == VisualEffect.Kind.BEFORE_AFTER
                        ? new VisualEffect.CompareConfig(
                                List.of(mark),
                                List.of(
                                        new VisualEffect.Mark(
                                                "After",
                                                VisualEffect.Shape.CIRCLE,
                                                VisualEffect.Color.GREEN,
                                                point,
                                                0.6,
                                                0.5)))
                        : null,
                kind == VisualEffect.Kind.SCENE_3D
                        ? new VisualEffect.SpaceConfig(
                                VisualEffect.Mode.ROTATE,
                                List.of(
                                        new VisualEffect.Solid(
                                                "Layer",
                                                VisualEffect.SolidShape.BOX,
                                                cyan,
                                                new VisualEffect.Vector(0.0, 0.0, 0.0),
                                                new VisualEffect.Vector(0.0, 40.0, 0.0),
                                                40.0,
                                                12.0,
                                                40.0)),
                                new VisualEffect.Camera(-35.0, 25.0, 1.0),
                                new VisualEffect.Camera(45.0, 35.0, 1.0))
                        : null,
                kind == VisualEffect.Kind.PLAYGROUND
                        ? new VisualEffect.PlaygroundConfig("console.log([3, 1, 2]);")
                        : null);
    }
}
