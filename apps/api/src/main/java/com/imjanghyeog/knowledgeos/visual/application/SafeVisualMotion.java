package com.imjanghyeog.knowledgeos.visual.application;

import com.imjanghyeog.knowledgeos.visual.domain.VisualPublicationFailure;

import java.util.ArrayList;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.imjanghyeog.knowledgeos.visual.domain.VisualAnimationProperty;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElement;
import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.MotionCue;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.MotionTimeline;

/** Projects validated canonical animation into the explicit public allowlist. */
public final class SafeVisualMotion {
    private SafeVisualMotion() {}

    public static MotionTimeline project(VisualScene scene) {
        var elements =
                scene.visibleElements().stream()
                        .collect(Collectors.toMap(VisualElement::id, Function.identity()));
        var cues = new ArrayList<MotionCue>();
        for (var animation : scene.animations()) {
            if (!animation.playable()) {
                continue;
            }
            int x1;
            int y1;
            int x2 = 0;
            int y2 = 0;
            int width = 0;
            int height = 0;
            if (animation.property() == VisualAnimationProperty.HIGHLIGHT) {
                var element = elements.get(animation.targetId());
                if (element == null) {
                    continue;
                }
                x1 = element.x();
                y1 = element.y();
                width = element.width();
                height = element.height();
            } else {
                var edge =
                        scene.connections().stream()
                                .filter(connection -> connection.id().equals(animation.targetId()))
                                .findFirst()
                                .orElse(null);
                if (edge == null) {
                    continue;
                }
                var from = elements.get(edge.fromElementId());
                var to = elements.get(edge.toElementId());
                if (from == null || to == null) {
                    continue;
                }
                double dx = to.x() + to.width() / 2.0 - from.x() - from.width() / 2.0;
                double dy = to.y() + to.height() / 2.0 - from.y() - from.height() / 2.0;
                double length = Math.hypot(dx, dy);
                double start = boundary(from, dx, dy) + 4 / length;
                double end = 1 - boundary(to, dx, dy) - 8 / length;
                if (!Double.isFinite(start) || !Double.isFinite(end) || start >= end) {
                    throw VisualPublicationFailure.invalid();
                }
                x1 = (int) Math.round(from.x() + from.width() / 2.0 + dx * start);
                y1 = (int) Math.round(from.y() + from.height() / 2.0 + dy * start);
                x2 = (int) Math.round(from.x() + from.width() / 2.0 + dx * end);
                y2 = (int) Math.round(from.y() + from.height() / 2.0 + dy * end);
            }
            cues.add(
                    new MotionCue(
                            animation.property().name(),
                            animation.startMillis(),
                            animation.durationMillis(),
                            animation.repeatCount(),
                            animation.easing(),
                            animation.direction(),
                            animation.color(),
                            animation.size(),
                            x1,
                            y1,
                            x2,
                            y2,
                            width,
                            height));
        }
        var graphics =
                scene.graphics().stream()
                        .filter(graphic -> !graphic.hidden())
                        .map(
                                graphic ->
                                        new VisualPublicationModels.Graphic(
                                                graphic.kind().name(),
                                                graphic.x(),
                                                graphic.y(),
                                                graphic.width(),
                                                graphic.height(),
                                                graphic.label(),
                                                graphic.unit(),
                                                graphic.maxValue(),
                                                graphic.color(),
                                                graphic.keyframes().stream()
                                                        .map(
                                                                frame ->
                                                                        new VisualPublicationModels
                                                                                .GraphicKeyframe(
                                                                                frame.timeMillis(),
                                                                                frame.value(),
                                                                                frame.text()))
                                                        .toList(),
                                                graphic.interpolation(),
                                                graphic.orientation()))
                        .toList();
        var effects =
                scene.effects().stream()
                        .filter(effect -> !effect.hidden())
                        .map(com.imjanghyeog.knowledgeos.visual.application.EffectRenderer::project)
                        .toList();
        return cues.isEmpty() && graphics.isEmpty() && effects.isEmpty()
                ? null
                : new MotionTimeline(
                        scene.durationMillis(),
                        java.util.List.copyOf(cues),
                        graphics,
                        com.imjanghyeog.knowledgeos.visual.domain.VisualGraphic.referenceMillis(
                                scene.graphics(), scene.durationMillis()),
                        effects,
                        scene.playbackDrive().name());
    }

    private static double boundary(VisualElement element, double dx, double dy) {
        if (element.type() == com.imjanghyeog.knowledgeos.visual.domain.VisualElementType.CIRCLE) {
            return Math.min(element.width(), element.height()) / (2 * Math.hypot(dx, dy));
        }
        if (element.type()
                == com.imjanghyeog.knowledgeos.visual.domain.VisualElementType.DECISION) {
            return 1 / (Math.abs(2 * dx / element.width()) + Math.abs(2 * dy / element.height()));
        }
        return Math.min(
                dx == 0 ? Double.POSITIVE_INFINITY : element.width() / (2.0 * Math.abs(dx)),
                dy == 0 ? Double.POSITIVE_INFINITY : element.height() / (2.0 * Math.abs(dy)));
    }
}
