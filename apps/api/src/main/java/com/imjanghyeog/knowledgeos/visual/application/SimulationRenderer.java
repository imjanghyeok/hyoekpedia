package com.imjanghyeog.knowledgeos.visual.application;

import java.nio.charset.StandardCharsets;

import com.imjanghyeog.knowledgeos.visual.domain.VisualElement;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElementType;
import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Cell;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Frame;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Tone;

/** Application SVG primitives only; the same computed cells are used during playback. */
public final class SimulationRenderer {
    private SimulationRenderer() {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualReviewedSimulation")
    public record Projection(
            int x,
            int y,
            int width,
            int height,
            String title,
            String conditions,
            SimulationTrace trace) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationPreview")
    public record Preview(String svg, Projection simulation) {}

    public static Projection project(VisualSimulation definition) {
        return new Projection(
                definition.x(),
                definition.y(),
                definition.width(),
                definition.height(),
                definition.title(),
                definition.conditions(),
                SimulationEngine.calculate(
                        definition.kind(),
                        definition.input(),
                        definition.width(),
                        definition.height()));
    }

    public static Preview preview(VisualSimulation definition) {
        var projection = project(definition);
        return SimulationResponseLimit.preview(new Preview(svg(projection), projection));
    }

    public static String svg(Projection projection) {
        return svg(projection, projection.trace().frames().getLast());
    }

    public static String svgAt(Projection projection, double progress) {
        if (!Double.isFinite(progress) || progress < 0 || progress > 1) {
            throw SimulationEngine.invalid();
        }
        var frames = projection.trace().frames();
        return svg(
                projection,
                frames.get(
                        Math.min(frames.size() - 1, (int) Math.floor(progress * frames.size()))));
    }

    private static String svg(Projection projection, Frame frame) {
        var out = new StringBuilder();
        out.append("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"")
                .append(projection.width())
                .append("\" height=\"")
                .append(projection.height())
                .append("\" viewBox=\"0 0 ")
                .append(projection.width())
                .append(" ")
                .append(projection.height())
                .append("\"><rect width=\"100%\" height=\"100%\" fill=\"#0b1220\"/>");
        SafeVisualSvgRenderer.text(
                out,
                new VisualElement(
                        "",
                        VisualElementType.HEADLINE,
                        projection.title(),
                        20,
                        16,
                        projection.width() - 40,
                        72,
                        0,
                        false,
                        false),
                false,
                16,
                28);
        for (var link : frame.links()) {
            geometry(
                    projection,
                    Math.min(link.x1(), link.x2()),
                    Math.min(link.y1(), link.y2()),
                    Math.abs(link.x2() - link.x1()),
                    Math.abs(link.y2() - link.y1()));
            String color = link.active() ? "#f1c875" : "#536a83";
            line(out, link.x1(), link.y1(), link.x2(), link.y2(), color, link.active() ? 3 : 1);
            if (!link.label().isBlank()) {
                double x = (link.x1() + link.x2()) / 2, y = (link.y1() + link.y2()) / 2;
                double labelWidth = Math.min(80, link.label().length() * 7.2 + 12);
                out.append("<rect x=\"")
                        .append(x - labelWidth / 2)
                        .append("\" y=\"")
                        .append(y - 12)
                        .append("\" width=\"")
                        .append(labelWidth)
                        .append("\" height=\"24\" fill=\"#0b1220\"/>");
                text(out, link.label(), x, y + 5, 12, color);
            }
            // Ring outline segments have neither an active direction nor a label.
            if (link.active() || !link.label().isBlank()) {
                double dx = link.x2() - link.x1(),
                        dy = link.y2() - link.y1(),
                        length = Math.hypot(dx, dy);
                if (length > 12) {
                    double ux = dx / length, uy = dy / length;
                    line(
                            out,
                            link.x2(),
                            link.y2(),
                            link.x2() - ux * 10 + uy * 5,
                            link.y2() - uy * 10 - ux * 5,
                            color,
                            2);
                    line(
                            out,
                            link.x2(),
                            link.y2(),
                            link.x2() - ux * 10 - uy * 5,
                            link.y2() - uy * 10 + ux * 5,
                            color,
                            2);
                }
            }
        }
        for (Cell cell : frame.cells()) {
            geometry(projection, cell.x(), cell.y(), cell.width(), cell.height());
            String fill =
                    cell.key().startsWith("server-") && cell.tone() != Tone.ACTIVE
                            ? new String[] {
                                        "#8bd3ff", "#81d8b7", "#c5a1f3", "#ee9eab", "#f1c875",
                                        "#7bd8dc", "#b2bcf5", "#edae7a"
                                    }
                                    [(int) cell.value()]
                            : tone(cell.tone());
            if (cell.shape() == SimulationTrace.Shape.NODE) {
                out.append("<circle cx=\"")
                        .append(cell.x() + cell.width() / 2)
                        .append("\" cy=\"")
                        .append(cell.y() + cell.height() / 2)
                        .append("\" r=\"")
                        .append(Math.min(cell.width(), cell.height()) / 2)
                        .append("\" fill=\"")
                        .append(fill)
                        .append("\"><title>")
                        .append(xml(cell.detail()))
                        .append("</title></circle>");
            } else {
                out.append("<rect x=\"")
                        .append(cell.x())
                        .append("\" y=\"")
                        .append(cell.y())
                        .append("\" width=\"")
                        .append(cell.width())
                        .append("\" height=\"")
                        .append(cell.height())
                        .append("\" rx=\"")
                        .append(cell.shape() == SimulationTrace.Shape.BAR ? 2 : 8)
                        .append("\" fill=\"")
                        .append(fill)
                        .append("\"/>");
            }
            double cx = cell.x() + cell.width() / 2;
            if (!cell.label().isBlank()) {
                boolean bar = cell.shape() == SimulationTrace.Shape.BAR;
                double cy =
                        bar
                                ? cell.y() - 8
                                : !cell.detail().isBlank() && cell.height() < 44
                                        ? cell.y() + 15
                                        : cell.y() + cell.height() / 2 + 5;
                text(
                        out,
                        cell.label(),
                        cx,
                        cy,
                        font(cell),
                        bar || cell.tone() == Tone.OUTSIDE ? "#e8f1ff" : "#0b1220");
            }
            if (!cell.detail().isBlank() && cell.width() >= 36) {
                boolean card = cell.shape() == SimulationTrace.Shape.CARD;
                double cy = card ? cell.y() + cell.height() - 8 : cell.y() + cell.height() + 20;
                text(
                        out,
                        cell.detail(),
                        cx,
                        cy,
                        12,
                        card && cell.tone() != Tone.OUTSIDE ? "#142234" : "#c7d9eb");
            }
        }
        out.append("</svg>");
        if (out.toString().getBytes(StandardCharsets.UTF_8).length
                > SafeVisualSvgRenderer.MAX_BYTES) {
            throw SimulationEngine.invalid();
        }
        return out.toString();
    }

    static int font(Cell cell) {
        int cap = Math.min(18, (int) cell.height() - 8);
        if (!cell.detail().isBlank()
                && cell.shape() == SimulationTrace.Shape.CARD
                && cell.height() < 44) {
            cap = Math.min(cap, 12);
        }
        return Math.max(
                8,
                Math.min(
                        cap,
                        (int)
                                Math.floor(
                                        (cell.width() - 8)
                                                / Math.max(
                                                        1,
                                                        SafeVisualSvgRenderer.textUnits(
                                                                cell.label())))));
    }

    private static void geometry(Projection p, double x, double y, double width, double height) {
        if (!Double.isFinite(x)
                || !Double.isFinite(y)
                || !Double.isFinite(width)
                || !Double.isFinite(height)
                || x < 0
                || y < 0
                || width < 0
                || height < 0
                || x + width > p.width() + 0.01
                || y + height > p.height() + 0.01) {
            throw SimulationEngine.invalid();
        }
    }

    private static String tone(Tone tone) {
        return switch (tone) {
            case ACTIVE -> "#f1c875";
            case DONE -> "#81d8b7";
            case OUTSIDE -> "#33445c";
            case MISS -> "#ee9eab";
            case DEFAULT -> "#8bd3ff";
        };
    }

    private static void text(
            StringBuilder out, String value, double x, double y, int size, String color) {
        out.append("<text x=\"")
                .append(x)
                .append("\" y=\"")
                .append(y)
                .append("\" fill=\"")
                .append(color)
                .append("\" font-family=\"Arial,sans-serif\" font-size=\"")
                .append(size)
                .append("\" text-anchor=\"middle\">")
                .append(xml(value))
                .append("</text>");
    }

    private static void line(
            StringBuilder out,
            double x1,
            double y1,
            double x2,
            double y2,
            String color,
            int width) {
        out.append("<line x1=\"")
                .append(x1)
                .append("\" y1=\"")
                .append(y1)
                .append("\" x2=\"")
                .append(x2)
                .append("\" y2=\"")
                .append(y2)
                .append("\" stroke=\"")
                .append(color)
                .append("\" stroke-width=\"")
                .append(width)
                .append("\"/>");
    }

    private static String xml(String text) {
        return text.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&apos;");
    }
}
