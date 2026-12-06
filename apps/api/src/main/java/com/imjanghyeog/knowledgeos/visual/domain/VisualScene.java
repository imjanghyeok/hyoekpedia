package com.imjanghyeog.knowledgeos.visual.domain;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

public record VisualScene(
        String id,
        int width,
        int height,
        long durationMillis,
        List<VisualElement> elements,
        List<VisualConnection> connections,
        List<VisualAnimation> animations,
        List<VisualGraphic> graphics,
        List<VisualGroup> groups,
        List<VisualChart> charts,
        List<VisualSimulation> simulations,
        List<VisualEffect> effects,
        PlaybackDrive playbackDrive) {
    public enum PlaybackDrive {
        TIMELINE,
        SCROLL;

        @com.fasterxml.jackson.annotation.JsonCreator
        public static PlaybackDrive read(Object value) {
            if (value instanceof String text) {
                try {
                    return valueOf(text);
                } catch (IllegalArgumentException failure) {
                    throw invalidDrive();
                }
            }
            throw invalidDrive();
        }

        private static VisualExplanationException invalidDrive() {
            return new VisualExplanationException(
                    VisualExplanationErrorCode.INVALID_STRUCTURE, "Unknown playback drive");
        }
    }

    public VisualScene(
            String id,
            int width,
            int height,
            long durationMillis,
            List<VisualElement> elements,
            List<VisualConnection> connections,
            List<VisualAnimation> animations,
            List<VisualGraphic> graphics,
            List<VisualGroup> groups,
            List<VisualChart> charts,
            List<VisualSimulation> simulations) {
        this(
                id,
                width,
                height,
                durationMillis,
                elements,
                connections,
                animations,
                graphics,
                groups,
                charts,
                simulations,
                List.of(),
                PlaybackDrive.TIMELINE);
    }

    public VisualScene(
            String id,
            int width,
            int height,
            long durationMillis,
            List<VisualElement> elements,
            List<VisualConnection> connections,
            List<VisualAnimation> animations) {
        this(
                id,
                width,
                height,
                durationMillis,
                elements,
                connections,
                animations,
                List.of(),
                List.of(),
                List.of());
    }

    public VisualScene(
            String id,
            int width,
            int height,
            long durationMillis,
            List<VisualElement> elements,
            List<VisualConnection> connections,
            List<VisualAnimation> animations,
            List<VisualGraphic> graphics) {
        this(
                id,
                width,
                height,
                durationMillis,
                elements,
                connections,
                animations,
                graphics,
                List.of(),
                List.of());
    }

    public VisualScene(
            String id,
            int width,
            int height,
            long durationMillis,
            List<VisualElement> elements,
            List<VisualConnection> connections,
            List<VisualAnimation> animations,
            List<VisualGraphic> graphics,
            List<VisualGroup> groups) {
        this(
                id,
                width,
                height,
                durationMillis,
                elements,
                connections,
                animations,
                graphics,
                groups,
                List.of());
    }

    public VisualScene(
            String id,
            int width,
            int height,
            long durationMillis,
            List<VisualElement> elements,
            List<VisualConnection> connections,
            List<VisualAnimation> animations,
            List<VisualGraphic> graphics,
            List<VisualGroup> groups,
            List<VisualChart> charts) {
        this(
                id,
                width,
                height,
                durationMillis,
                elements,
                connections,
                animations,
                graphics,
                groups,
                charts,
                List.of());
    }

    public VisualScene {
        playbackDrive = playbackDrive == null ? PlaybackDrive.TIMELINE : playbackDrive;
        effects =
                effects == null ? List.of() : immutableList(effects, "Scene effects are required");
        elements = immutableList(elements, "Scene elements are required");
        connections = immutableList(connections, "Scene connections are required");
        animations = immutableList(animations, "Scene animations are required");
        graphics =
                graphics == null
                        ? List.of()
                        : immutableList(graphics, "Scene graphics are required");
        groups = groups == null ? List.of() : immutableList(groups, "Scene groups are required");
        charts = charts == null ? List.of() : immutableList(charts, "Scene charts are required");
        simulations =
                simulations == null
                        ? List.of()
                        : immutableList(simulations, "Scene simulations are required");
    }

    /** A hidden group removes all members from every safe projection, not only its outline. */
    public List<VisualElement> visibleElements() {
        Set<String> concealed =
                groups.stream()
                        .filter(VisualGroup::hidden)
                        .flatMap(group -> group.elementIds().stream())
                        .collect(Collectors.toSet());
        return elements.stream()
                .filter(element -> !element.hidden() && !concealed.contains(element.id()))
                .toList();
    }

    private static <T> List<T> immutableList(List<T> values, String message) {
        if (values == null || values.stream().anyMatch(value -> value == null)) {
            throw new VisualExplanationException(
                    VisualExplanationErrorCode.INVALID_STRUCTURE, message);
        }
        return List.copyOf(values);
    }
}
