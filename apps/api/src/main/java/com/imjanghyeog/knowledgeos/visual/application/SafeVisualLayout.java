package com.imjanghyeog.knowledgeos.visual.application;

import java.util.Optional;

import com.imjanghyeog.knowledgeos.visual.domain.VisualGroup;
import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;

/** Layout for application-owned group outlines and relationship labels, shared with crop policy. */
public final class SafeVisualLayout {
    private SafeVisualLayout() {}

    public record Bounds(int x, int y, int width, int height) {}

    public static Optional<Bounds> groupBounds(VisualScene scene, VisualGroup group) {
        if (group.hidden()) {
            return Optional.empty();
        }
        var members =
                scene.visibleElements().stream()
                        .filter(element -> group.elementIds().contains(element.id()))
                        .toList();
        if (members.isEmpty()) {
            return Optional.empty();
        }
        int left =
                Math.max(
                        0,
                        members.stream().mapToInt(element -> element.x()).min().orElseThrow() - 24);
        int top =
                Math.max(
                        0,
                        members.stream().mapToInt(element -> element.y()).min().orElseThrow()
                                - (group.label() == null || group.label().isBlank() ? 24 : 72));
        int right =
                Math.min(
                        1080,
                        members.stream()
                                        .mapToInt(element -> element.x() + element.width())
                                        .max()
                                        .orElseThrow()
                                + 24);
        int bottom =
                Math.min(
                        1920,
                        members.stream()
                                        .mapToInt(element -> element.y() + element.height())
                                        .max()
                                        .orElseThrow()
                                + 24);
        return Optional.of(new Bounds(left, top, right - left, bottom - top));
    }

    public static Bounds relationshipBounds(int x1, int y1, int x2, int y2) {
        boolean horizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
        int width = horizontal ? Math.min(240, (int) Math.hypot(x2 - x1, y2 - y1) - 16) : 240;
        int x = (x1 + x2) / 2 + (horizontal ? -width / 2 : y2 >= y1 ? 20 : -width - 20);
        int y = (y1 + y2) / 2 + (horizontal ? x2 >= x1 ? -84 : 12 : -36);
        return new Bounds(
                Math.max(0, Math.min(1080 - width, x)), Math.max(0, Math.min(1848, y)), width, 72);
    }

    public static int contentHeight(VisualScene scene) {
        int bottom =
                scene.visibleElements().stream()
                        .mapToInt(element -> element.y() + element.height())
                        .max()
                        .orElse(0);
        bottom =
                Math.max(
                        bottom,
                        scene.graphics().stream()
                                .filter(graphic -> !graphic.hidden())
                                .mapToInt(graphic -> graphic.y() + graphic.height())
                                .max()
                                .orElse(0));
        bottom =
                Math.max(
                        bottom,
                        scene.charts().stream()
                                .filter(chart -> !chart.hidden())
                                .mapToInt(chart -> chart.y() + chart.height())
                                .max()
                                .orElse(0));
        bottom =
                Math.max(
                        bottom,
                        scene.simulations().stream()
                                .filter(simulation -> !simulation.hidden())
                                .mapToInt(simulation -> simulation.y() + simulation.height())
                                .max()
                                .orElse(0));
        bottom =
                Math.max(
                        bottom,
                        scene.effects().stream()
                                .filter(effect -> !effect.hidden())
                                .mapToInt(effect -> effect.y() + effect.height())
                                .max()
                                .orElse(0));
        for (var group : scene.groups()) {
            var bounds = groupBounds(scene, group);
            if (bounds.isPresent()) {
                bottom = Math.max(bottom, bounds.get().y() + bounds.get().height());
            }
        }
        var visible = scene.visibleElements();
        for (var edge : scene.connections()) {
            if (edge.label() == null || edge.label().isBlank()) {
                continue;
            }
            var from =
                    visible.stream()
                            .filter(element -> element.id().equals(edge.fromElementId()))
                            .findFirst();
            var to =
                    visible.stream()
                            .filter(element -> element.id().equals(edge.toElementId()))
                            .findFirst();
            if (from.isEmpty() || to.isEmpty()) {
                continue;
            }
            var points = SafeVisualSvgRenderer.connectionPoints(from.get(), to.get());
            var bounds = relationshipBounds(points[0], points[1], points[2], points[3]);
            bottom = Math.max(bottom, bounds.y() + bounds.height());
        }
        return Math.min(1920, Math.max(320, (bottom == 0 ? 1900 : bottom) + 20));
    }
}
