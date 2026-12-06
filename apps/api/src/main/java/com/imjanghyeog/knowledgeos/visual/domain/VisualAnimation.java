package com.imjanghyeog.knowledgeos.visual.domain;

import java.util.Set;

/** Optional style fields default when reading a six-field schema1 revision. */
public record VisualAnimation(
        String id,
        VisualAnimationTargetType targetType,
        String targetId,
        VisualAnimationProperty property,
        long startMillis,
        long durationMillis,
        String easing,
        String direction,
        Integer repeatCount,
        String color,
        Integer size,
        Integer motionVersion) {
    public VisualAnimation {
        motionVersion =
                motionVersion == null
                        ? (property == VisualAnimationProperty.HIGHLIGHT ? 1 : 0)
                        : motionVersion;
        easing = easing == null ? "LINEAR" : easing;
        direction = direction == null ? "FORWARD" : direction;
        repeatCount = repeatCount == null ? 1 : repeatCount;
        color = color == null ? "CYAN" : color;
        size = size == null ? 12 : size;
        if (!Set.of("LINEAR", "EASE_IN_OUT").contains(easing)
                || !Set.of("FORWARD", "REVERSE").contains(direction)
                || !Set.of("CYAN", "GOLD", "PURPLE", "GREEN").contains(color)
                || motionVersion < 0
                || motionVersion > 1
                || repeatCount < 1
                || repeatCount > 10
                || size < 6
                || size > 24) {
            throw new VisualExplanationException(
                    VisualExplanationErrorCode.INVALID_STRUCTURE, "Invalid motion options");
        }
    }

    public VisualAnimation(
            String id,
            VisualAnimationTargetType targetType,
            String targetId,
            VisualAnimationProperty property,
            long startMillis,
            long durationMillis) {
        this(
                id,
                targetType,
                targetId,
                property,
                startMillis,
                durationMillis,
                null,
                null,
                null,
                null,
                null,
                null);
    }

    public VisualAnimation(
            String id,
            VisualAnimationTargetType targetType,
            String targetId,
            VisualAnimationProperty property,
            long startMillis,
            long durationMillis,
            String easing,
            String direction,
            Integer repeatCount,
            String color,
            Integer size) {
        this(
                id,
                targetType,
                targetId,
                property,
                startMillis,
                durationMillis,
                easing,
                direction,
                repeatCount,
                color,
                size,
                1);
    }

    public boolean playable() {
        return motionVersion == 1
                && (property == VisualAnimationProperty.CONNECTION_PROGRESS
                        || property == VisualAnimationProperty.HIGHLIGHT);
    }
}
