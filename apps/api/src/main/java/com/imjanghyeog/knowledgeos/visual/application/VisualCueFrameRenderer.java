package com.imjanghyeog.knowledgeos.visual.application;

import java.util.Map;
import com.imjanghyeog.knowledgeos.visual.domain.VisualAnimation;
import com.imjanghyeog.knowledgeos.visual.domain.VisualAnimationProperty;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElement;
import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;

/** Same finite timeline math and fixed overlay primitives as the reader cueFrame. */
final class VisualCueFrameRenderer {
    private VisualCueFrameRenderer() {}

    record Frame(double x, double y, double opacity) {}

    static Frame frame(VisualAnimation cue, long time, int[] points) {
        long elapsed = time - cue.startMillis();
        if (!cue.playable() || elapsed < 0 || elapsed >= cue.durationMillis() * cue.repeatCount()) {
            return null;
        }
        double phase = (elapsed % cue.durationMillis()) / (double) cue.durationMillis();
        double eased = cue.easing().equals("EASE_IN_OUT") ? phase * phase * (3 - 2 * phase) : phase;
        double progress = cue.direction().equals("REVERSE") ? 1 - eased : eased;
        return new Frame(
                points[0] + (points[2] - points[0]) * progress,
                points[1] + (points[3] - points[1]) * progress,
                0.2 + 0.8 * Math.sin(Math.PI * phase));
    }

    static void append(
            StringBuilder svg, VisualScene scene, Map<String, VisualElement> visible, long time) {
        for (var cue : scene.animations()) {
            if (!cue.playable()) {
                continue;
            }
            boolean highlight = cue.property() == VisualAnimationProperty.HIGHLIGHT;
            VisualElement target = highlight ? visible.get(cue.targetId()) : null;
            int[] points;
            if (highlight) {
                if (target == null) {
                    continue;
                }
                points = new int[] {target.x(), target.y(), 0, 0};
            } else {
                var edge =
                        scene.connections().stream()
                                .filter(item -> item.id().equals(cue.targetId()))
                                .findFirst()
                                .orElse(null);
                if (edge == null) {
                    continue;
                }
                var from = visible.get(edge.fromElementId());
                var to = visible.get(edge.toElementId());
                if (from == null || to == null) {
                    continue;
                }
                points = SafeVisualSvgRenderer.connectionPoints(from, to);
            }
            var frame = frame(cue, time, points);
            if (frame == null) {
                continue;
            }
            String color =
                    switch (cue.color()) {
                        case "GOLD" -> "#f8d788";
                        case "PURPLE" -> "#c4adff";
                        case "GREEN" -> "#8cdec1";
                        default -> "#9eefff";
                    };
            if (highlight) {
                svg.append("<rect x=\"")
                        .append(target.x())
                        .append("\" y=\"")
                        .append(target.y())
                        .append("\" width=\"")
                        .append(target.width())
                        .append("\" height=\"")
                        .append(target.height())
                        .append("\" rx=\"16\" fill=\"")
                        .append(color)
                        .append("\" fill-opacity=\"")
                        .append(frame.opacity() * 0.12)
                        .append("\" stroke=\"")
                        .append(color)
                        .append("\" stroke-width=\"6\" stroke-opacity=\"")
                        .append(frame.opacity())
                        .append("\"/>");
            } else {
                svg.append("<g transform=\"translate(")
                        .append(frame.x())
                        .append(" ")
                        .append(frame.y())
                        .append(")\">");
                circle(svg, cue.size() * 2.5, color, 0.07);
                circle(svg, cue.size() * 1.65, color, 0.2);
                circle(svg, cue.size(), color, 1);
                circle(svg, cue.size() * 0.45, "#ffffff", 1);
                svg.append("</g>");
            }
        }
    }

    private static void circle(StringBuilder svg, double radius, String color, double opacity) {
        svg.append("<circle r=\"")
                .append(radius)
                .append("\" fill=\"")
                .append(color)
                .append("\" opacity=\"")
                .append(opacity)
                .append("\"/>");
    }
}
