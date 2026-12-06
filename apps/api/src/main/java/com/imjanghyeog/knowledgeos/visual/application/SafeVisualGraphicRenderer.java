package com.imjanghyeog.knowledgeos.visual.application;

import com.imjanghyeog.knowledgeos.visual.domain.VisualElement;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElementType;
import com.imjanghyeog.knowledgeos.visual.domain.VisualGraphic;

/** Bounded reference diagrams. Dynamic playback is an application-owned overlay. */
final class SafeVisualGraphicRenderer {
    private SafeVisualGraphicRenderer() {}

    static void append(
            StringBuilder svg, VisualGraphic graphic, long duration, long referenceMillis) {
        append(svg, graphic, duration, referenceMillis, false);
    }

    private static void append(
            StringBuilder svg,
            VisualGraphic graphic,
            long duration,
            long referenceMillis,
            boolean frameMode) {
        validateAllLabels(graphic, referenceMillis);
        var frame = graphic.frameAt(referenceMillis);
        String color =
                switch (graphic.color()) {
                    case "GOLD" -> "#f8d788";
                    case "PURPLE" -> "#c4adff";
                    case "GREEN" -> "#8cdec1";
                    default -> "#9eefff";
                };
        if (graphic.kind() == VisualGraphic.Kind.CONNECTOR) {
            svg.append("<rect x=\"")
                    .append(graphic.x())
                    .append("\" y=\"")
                    .append(graphic.y() + 2)
                    .append("\" width=\"")
                    .append(graphic.width())
                    .append("\" height=\"")
                    .append(graphic.height() - 4)
                    .append("\" fill=\"#0b1220\"/>");
        } else {
            svg.append("<rect x=\"")
                    .append(graphic.x())
                    .append("\" y=\"")
                    .append(graphic.y())
                    .append("\" width=\"")
                    .append(graphic.width())
                    .append("\" height=\"")
                    .append(graphic.height())
                    .append(
                            "\" rx=\"20\" fill=\"#111d30\" stroke=\"#293c55\" stroke-width=\"2\"/>");
        }
        label(
                svg,
                graphic,
                graphic.label()
                        + (graphic.kind() == VisualGraphic.Kind.LINE_CHART
                                        && !graphic.unit().isBlank()
                                ? " (" + graphic.unit() + ")"
                                : ""),
                graphic.kind() == VisualGraphic.Kind.CONNECTOR
                                && graphic.orientation().equals("VERTICAL")
                        ? (graphic.height() - 144) / 2
                        : 0,
                84);
        int top = graphic.y() + 96;
        if (graphic.kind() == VisualGraphic.Kind.STACK) {
            int slot = (int) ((graphic.height() - 128) / graphic.maxValue());
            String[] entries =
                    frame.text().isEmpty() ? new String[0] : frame.text().split("\\n", -1);
            if (entries.length == 0) {
                label(svg, graphic, "빈 stack", 96, graphic.height() - 96);
            }
            for (int i = 0; i < entries.length; i++) {
                int y = graphic.y() + graphic.height() - 24 - (entries.length - i) * slot;
                svg.append("<rect x=\"")
                        .append(graphic.x() + 20)
                        .append("\" y=\"")
                        .append(y)
                        .append("\" width=\"")
                        .append(graphic.width() - 40)
                        .append("\" height=\"")
                        .append(slot - 8)
                        .append("\" rx=\"12\" fill=\"#1f3c50\" stroke=\"")
                        .append(color)
                        .append("\" stroke-width=\"2\"/>");
                SafeVisualSvgRenderer.text(
                        svg,
                        new VisualElement(
                                "",
                                VisualElementType.TEXT,
                                entries[i],
                                graphic.x() + 20,
                                y,
                                graphic.width() - 40,
                                slot - 8,
                                0,
                                false,
                                false),
                        true,
                        32);
            }
        } else if (graphic.kind() == VisualGraphic.Kind.CONNECTOR) {
            boolean vertical = graphic.orientation().equals("VERTICAL");
            int x1 = vertical ? graphic.x() + graphic.width() - 16 : graphic.x() + 8;
            int y1 = vertical ? graphic.y() + 8 : graphic.y() + graphic.height() / 2;
            int x2 = vertical ? x1 : graphic.x() + graphic.width() - 18;
            int y2 = vertical ? graphic.y() + graphic.height() - 18 : y1;
            svg.append("<line x1=\"")
                    .append(x1)
                    .append("\" y1=\"")
                    .append(y1)
                    .append("\" x2=\"")
                    .append(x2)
                    .append("\" y2=\"")
                    .append(y2)
                    .append("\" stroke=\"")
                    .append(color)
                    .append("\" stroke-width=\"4\"");
            if (frame.value() == 0) {
                svg.append(" stroke-dasharray=\"8 8\" opacity=\"0.3\"");
            }
            svg.append("/>");
            if (frame.value() > 0) {
                svg.append("<path d=\"M")
                        .append(vertical ? x2 - 8 : x2 - 6)
                        .append(" ")
                        .append(vertical ? y2 - 6 : y2 - 8)
                        .append("L")
                        .append(vertical ? x2 : x2 + 10)
                        .append(" ")
                        .append(vertical ? y2 + 10 : y2)
                        .append("L")
                        .append(vertical ? x2 + 8 : x2 - 6)
                        .append(" ")
                        .append(vertical ? y2 - 6 : y2 + 8)
                        .append("\" fill=\"none\" stroke=\"")
                        .append(color)
                        .append("\" stroke-width=\"4\"/>");
            }
            label(
                    svg,
                    graphic,
                    frame.value() > 0 ? "연결" : "해제",
                    vertical ? (graphic.height() - 144) / 2 + 84 : graphic.height() - 48,
                    48);
        } else if (graphic.kind() == VisualGraphic.Kind.QUEUE) {
            int tiles = (int) Math.ceil(frame.value() / graphic.maxValue() * 40);
            double tileWidth = (graphic.width() - 9 * 8) / 10.0;
            double tileHeight = Math.max(8, (graphic.height() - 160) / 4.0 - 6);
            for (int i = 0; i < (frameMode ? 40 : tiles); i++) {
                svg.append("<rect x=\"")
                        .append(graphic.x() + i % 10 * (tileWidth + 8))
                        .append("\" y=\"")
                        .append(top + i / 10 * (tileHeight + 6))
                        .append("\" width=\"")
                        .append(tileWidth)
                        .append("\" height=\"")
                        .append(tileHeight)
                        .append("\" rx=\"4\" fill=\"")
                        .append(color)
                        .append("\"");
                if (frameMode) {
                    svg.append(" opacity=\"").append(i < tiles ? 1 : 0.08).append("\"");
                }
                svg.append("/>");
            }
            label(
                    svg,
                    graphic,
                    (frameMode ? "" : number(referenceMillis / 1000.0) + "s · ")
                            + number(frame.value())
                            + " "
                            + graphic.unit(),
                    graphic.height() - 60,
                    60);
        } else if (graphic.kind() == VisualGraphic.Kind.LINE_CHART) {
            int left = graphic.x() + 180, right = graphic.x() + graphic.width() - 24;
            int bottom = graphic.y() + graphic.height() - 56;
            svg.append("<path d=\"M")
                    .append(left)
                    .append(" ")
                    .append(top)
                    .append("V")
                    .append(bottom)
                    .append("H")
                    .append(right)
                    .append("\" fill=\"none\" stroke=\"#6385b2\" stroke-width=\"2\"/>");
            svg.append("<polyline points=\"");
            Double previousValue = null;
            for (var point : graphic.keyframes()) {
                if (previousValue != null && graphic.interpolation().equals("STEP")) {
                    svg.append(left + (right - left) * point.timeMillis() / (double) duration)
                            .append(",")
                            .append(bottom - (bottom - top) * previousValue / graphic.maxValue())
                            .append(" ");
                }
                previousValue = point.value();
                svg.append(left + (right - left) * point.timeMillis() / (double) duration)
                        .append(",")
                        .append(bottom - (bottom - top) * point.value() / graphic.maxValue())
                        .append(" ");
            }
            svg.append("\" fill=\"none\" stroke=\"")
                    .append(color)
                    .append("\" stroke-width=\"5\"/>");
            chartText(svg, left - 12, top + 10, number(graphic.maxValue()), "end");
            chartText(svg, left - 12, bottom, "0", "end");
            chartText(svg, left, bottom + 40, "0", "start");
            chartText(svg, right, bottom + 40, number(duration / 1000.0) + " s", "end");
        } else {
            label(
                    svg,
                    graphic,
                    graphic.kind() == VisualGraphic.Kind.STATE
                            ? frame.text()
                            : number(frame.value()) + " " + graphic.unit(),
                    96,
                    graphic.height() - 96);
        }
    }

    static void appendFrame(StringBuilder svg, VisualGraphic graphic, long duration, long time) {
        svg.append("<g data-frame-kind=\"").append(graphic.kind().name()).append("\">");
        append(svg, graphic, duration, time, true);
        svg.append("</g>");
        if (graphic.kind() != VisualGraphic.Kind.LINE_CHART) {
            return;
        }
        double left = graphic.x() + 180, right = graphic.x() + graphic.width() - 24;
        double top = graphic.y() + 96, bottom = graphic.y() + graphic.height() - 56;
        double x = left + (right - left) * time / duration;
        double y = bottom - (bottom - top) * graphic.frameAt(time).value() / graphic.maxValue();
        String color =
                switch (graphic.color()) {
                    case "GOLD" -> "#f8d788";
                    case "PURPLE" -> "#c4adff";
                    case "GREEN" -> "#8cdec1";
                    default -> "#9eefff";
                };
        svg.append("<path d=\"M")
                .append(x)
                .append(" ")
                .append(top)
                .append("V")
                .append(bottom)
                .append("\" stroke=\"#6385b2\" stroke-width=\"2\"/><circle cx=\"")
                .append(x)
                .append("\" cy=\"")
                .append(y)
                .append("\" r=\"9\" fill=\"")
                .append(color)
                .append("\"/>");
    }

    private static void validateAllLabels(VisualGraphic graphic, long reference) {
        StringBuilder discarded = new StringBuilder();
        label(
                discarded,
                graphic,
                graphic.label()
                        + (graphic.kind() == VisualGraphic.Kind.LINE_CHART
                                        && !graphic.unit().isBlank()
                                ? " (" + graphic.unit() + ")"
                                : ""),
                0,
                84);
        if (graphic.kind() == VisualGraphic.Kind.STACK) {
            int slot = (int) ((graphic.height() - 128) / graphic.maxValue());
            for (var point : graphic.keyframes()) {
                if (point.value() == 0) {
                    label(discarded, graphic, "빈 stack", 96, graphic.height() - 96);
                } else
                    for (String entry : point.text().split("\\n", -1)) {
                        label(discarded, graphic, entry, 96, slot - 8);
                    }
            }
        } else if (graphic.kind() == VisualGraphic.Kind.STATE) {
            for (var frame : graphic.keyframes()) {
                label(discarded, graphic, frame.text(), 96, graphic.height() - 96);
            }
        } else if (graphic.kind() == VisualGraphic.Kind.COUNTER
                || graphic.kind() == VisualGraphic.Kind.QUEUE) {
            double largest =
                    graphic.keyframes().stream()
                            .mapToDouble(VisualGraphic.Keyframe::value)
                            .max()
                            .orElse(0);
            String worst =
                    number(largest)
                            + (graphic.interpolation().equals("LINEAR")
                                            && largest == Math.rint(largest)
                                    ? ".0"
                                    : "")
                            + " "
                            + graphic.unit();
            int offset = graphic.kind() == VisualGraphic.Kind.QUEUE ? graphic.height() - 60 : 96;
            int height = graphic.kind() == VisualGraphic.Kind.QUEUE ? 60 : graphic.height() - 96;
            label(discarded, graphic, worst, offset, height);
            if (graphic.kind() == VisualGraphic.Kind.QUEUE) {
                label(discarded, graphic, "60.0s · " + worst, offset, height);
            }
        }
    }

    private static void label(
            StringBuilder svg, VisualGraphic graphic, String text, int offset, int height) {
        SafeVisualSvgRenderer.text(
                svg,
                new VisualElement(
                        "",
                        VisualElementType.TEXT,
                        text,
                        graphic.x() + 20,
                        graphic.y() + offset,
                        graphic.width() - 40,
                        height,
                        0,
                        false,
                        false),
                false,
                32,
                graphic.kind() == VisualGraphic.Kind.COUNTER && offset == 96 ? 72 : 32);
    }

    private static void chartText(StringBuilder svg, int x, int y, String value, String anchor) {
        svg.append("<text x=\"")
                .append(x)
                .append("\" y=\"")
                .append(y)
                .append(
                        "\" fill=\"#e7eef8\" font-family=\"Arial,sans-serif\" font-size=\"32\" text-anchor=\"")
                .append(anchor)
                .append("\">")
                .append(value)
                .append("</text>");
    }

    private static String number(double value) {
        return value == Math.rint(value)
                ? Long.toString((long) value)
                : String.format(java.util.Locale.ROOT, "%.1f", Math.floor(value * 10 + 0.5) / 10);
    }
}
