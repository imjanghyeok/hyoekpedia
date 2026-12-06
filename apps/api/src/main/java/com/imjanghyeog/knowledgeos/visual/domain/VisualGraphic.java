package com.imjanghyeog.knowledgeos.visual.domain;

import java.util.List;
import java.util.Set;

/** Authored explanation data, never markup or executable configuration. */
public record VisualGraphic(
        String id,
        Kind kind,
        int x,
        int y,
        int width,
        int height,
        String label,
        String unit,
        double maxValue,
        String color,
        boolean hidden,
        List<Keyframe> keyframes,
        String interpolation,
        String orientation) {
    public enum Kind {
        QUEUE,
        COUNTER,
        LINE_CHART,
        STATE,
        CONNECTOR,
        STACK
    }

    public record Keyframe(long timeMillis, double value, String text) {
        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void rejectUnknown(String name, Object value) {
            throw invalid();
        }

        public Keyframe {
            text = text == null ? "" : text;
            if (timeMillis < 0
                    || timeMillis > 60000
                    || !Double.isFinite(value)
                    || value < 0
                    || value > 1000000
                    || text.length() > 160
                    || !safeText(text)) {
                throw invalid();
            }
        }
    }

    @com.fasterxml.jackson.annotation.JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw invalid();
    }

    public VisualGraphic {
        orientation = orientation == null ? "HORIZONTAL" : orientation;
        unit = unit == null ? "" : unit;
        interpolation = interpolation == null ? "LINEAR" : interpolation;
        color = color == null ? "CYAN" : color;
        if (!Set.of("HORIZONTAL", "VERTICAL").contains(orientation)
                || !Set.of("LINEAR", "STEP").contains(interpolation)
                || kind == null
                || label == null
                || label.isBlank()
                || label.length() > 60
                || unit.length() > 16
                || !safeText(label)
                || !safeText(unit)
                || !Double.isFinite(maxValue)
                || maxValue <= 0
                || maxValue > 1000000
                || !Set.of("CYAN", "GOLD", "PURPLE", "GREEN").contains(color)
                || x < 0
                || y < 0
                || width
                        < (kind == Kind.LINE_CHART
                                ? 480
                                : kind == Kind.CONNECTOR && orientation.equals("HORIZONTAL")
                                        ? 120
                                        : kind == Kind.CONNECTOR ? 160 : 240)
                || height
                        < (kind == Kind.QUEUE
                                        || kind == Kind.LINE_CHART
                                        || kind == Kind.CONNECTOR && orientation.equals("VERTICAL")
                                ? 240
                                : 160)
                || (long) x + width > 1080
                || (long) y + height > 1920
                || keyframes == null
                || keyframes.isEmpty()
                || keyframes.size() > 20
                || keyframes.stream().anyMatch(frame -> frame == null)) {
            throw invalid();
        }
        keyframes = List.copyOf(keyframes);
        if (kind == Kind.STACK) {
            if (maxValue != Math.rint(maxValue) || maxValue > 20 || height < 128 + maxValue * 52) {
                throw invalid();
            }
            for (var frame : keyframes) {
                if (frame.value() != Math.rint(frame.value())
                        || (frame.value() == 0
                                ? !frame.text().isEmpty()
                                : (frame.text().split("\\n", -1).length != frame.value()
                                        || java.util.Arrays.stream(frame.text().split("\\n", -1))
                                                .anyMatch(String::isBlank)))) {
                    throw invalid();
                }
            }
        }
        long previous = -1;
        for (var frame : keyframes) {
            if (frame.timeMillis() <= previous
                    || frame.value() > maxValue
                    || kind == Kind.CONNECTOR
                            && (maxValue != 1 || frame.value() != 0 && frame.value() != 1)
                    || (kind == Kind.QUEUE || kind == Kind.CONNECTOR || kind == Kind.STACK)
                            && previous >= 0
                            && frame.timeMillis() - previous < 500) {
                throw invalid();
            }
            previous = frame.timeMillis();
        }
        if (keyframes.getFirst().timeMillis() != 0) {
            throw invalid();
        }
    }

    public static long referenceMillis(List<VisualGraphic> graphics, long duration) {
        return graphics.stream()
                .filter(graphic -> !graphic.hidden() && graphic.kind() == Kind.QUEUE)
                .findFirst()
                .map(
                        graphic ->
                                graphic.keyframes().stream()
                                        .max(java.util.Comparator.comparingDouble(Keyframe::value))
                                        .orElseThrow()
                                        .timeMillis())
                .orElse(duration);
    }

    public Keyframe frameAt(long time) {
        var previous = keyframes.getFirst();
        for (var next : keyframes.subList(1, keyframes.size())) {
            if (time < next.timeMillis()) {
                double fraction =
                        Math.max(
                                0,
                                Math.min(
                                        1,
                                        (time - previous.timeMillis())
                                                / (double)
                                                        (next.timeMillis()
                                                                - previous.timeMillis())));
                double value =
                        kind == Kind.STATE
                                        || kind == Kind.CONNECTOR
                                        || kind == Kind.STACK
                                        || interpolation.equals("STEP")
                                ? previous.value()
                                : previous.value() + (next.value() - previous.value()) * fraction;
                return new Keyframe(Math.max(0, time), value, previous.text());
            }
            previous = next;
        }
        return previous;
    }

    private static boolean safeText(String value) {
        return value.codePoints()
                .allMatch(
                        point ->
                                point == 9
                                        || point == 10
                                        || point == 13
                                        || point >= 0x20 && point <= 0xd7ff
                                        || point >= 0xe000 && point <= 0xfffd
                                        || point >= 0x10000 && point <= 0x10ffff);
    }

    private static VisualExplanationException invalid() {
        return new VisualExplanationException(
                VisualExplanationErrorCode.INVALID_STRUCTURE, "Invalid explanation graphic");
    }
}
