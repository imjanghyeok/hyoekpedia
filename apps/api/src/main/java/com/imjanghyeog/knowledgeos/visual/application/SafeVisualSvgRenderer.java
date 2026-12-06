package com.imjanghyeog.knowledgeos.visual.application;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.imjanghyeog.knowledgeos.visual.domain.VisualElement;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElementType;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;

import org.springframework.stereotype.Component;

/** Application-generated static SVG only. Never interprets owner markup, URLs, styles or animation. */
@Component
public class SafeVisualSvgRenderer {
    public static final String VERSION = "svg-motion-v12";
    public static final int MAX_BYTES = 262144;

    public static final String FRAME_VERSION = VERSION + "-frame1";

    public String render(VisualScene scene) {
        return renderReference(scene);
    }

    public String renderFrame(VisualScene scene, long timeMillis) {
        if (timeMillis < 0
                || timeMillis > scene.durationMillis()
                || scene.durationMillis() > 60000) {
            throw invalid();
        }
        String base =
                render(scene)
                        .replace(
                                "<title>Static visual explanation</title>",
                                "<title>Visual timeline frame</title>");
        var svg = new StringBuilder(base.substring(0, base.length() - 6));
        int ordinal = 0;
        for (var effect : scene.effects()) {
            if (effect.hidden()) {
                continue;
            }
            svg.append("<g transform=\"translate(")
                    .append(effect.x())
                    .append(" ")
                    .append(effect.y())
                    .append(")\"><rect width=\"")
                    .append(effect.width())
                    .append("\" height=\"")
                    .append(effect.height())
                    .append("\" fill=\"#0b1220\"/>");
            EffectRenderer.append(
                    svg,
                    EffectRenderer.project(effect),
                    effect.progressAt(timeMillis),
                    "app-frame-effect-" + ordinal++);
            svg.append("</g>");
        }
        for (var graphic : scene.graphics()) {
            if (!graphic.hidden()) {
                SafeVisualGraphicRenderer.appendFrame(
                        svg, graphic, scene.durationMillis(), timeMillis);
            }
        }
        Map<String, VisualElement> visible = new LinkedHashMap<>();
        scene.visibleElements().forEach(element -> visible.put(element.id(), element));
        VisualCueFrameRenderer.append(svg, scene, visible, timeMillis);
        for (var simulation : scene.simulations()) {
            if (!simulation.hidden()) {
                svg.append("<g transform=\"translate(")
                        .append(simulation.x())
                        .append(" ")
                        .append(simulation.y())
                        .append(")\">")
                        .append(
                                SimulationRenderer.svgAt(
                                        SimulationRenderer.project(simulation),
                                        timeMillis / (double) scene.durationMillis()))
                        .append("</g>");
            }
        }
        svg.append("</svg>");
        if (svg.toString().getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            throw invalid();
        }
        return svg.toString();
    }

    private String renderReference(VisualScene scene) {
        if (scene.width() != 1080 || scene.height() != 1920) {
            throw invalid();
        }
        List<VisualElement> visible =
                scene.visibleElements().stream()
                        .sorted(Comparator.comparingInt(VisualElement::layer))
                        .toList();
        if (visible.size() > 100) {
            throw invalid();
        }
        Map<String, VisualElement> byId = new LinkedHashMap<>();
        for (VisualElement element : visible) {
            if (element.type() == null
                    || element.x() < 0
                    || element.y() < 0
                    || element.width() < 1
                    || element.height() < 1
                    || (long) element.x() + element.width() > 1080
                    || (long) element.y() + element.height() > 1920
                    || byId.put(element.id(), element) != null) {
                throw invalid();
            }
        }
        var connections =
                scene.connections().stream()
                        .filter(
                                edge ->
                                        byId.containsKey(edge.fromElementId())
                                                && byId.containsKey(edge.toElementId()))
                        .toList();
        if (connections.size() > 100) {
            throw invalid();
        }
        StringBuilder svg =
                new StringBuilder(
                                "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"1080\" height=\"1920\" viewBox=\"0 0 1080 1920\">")
                        .append(
                                "<title>Static visual explanation</title><rect width=\"1080\" height=\"1920\" fill=\"#0b1220\"/>")
                        .append(
                                "<defs><marker id=\"arrowhead\" markerUnits=\"userSpaceOnUse\" markerWidth=\"18\" markerHeight=\"18\" refX=\"16\" refY=\"9\" orient=\"auto\"><path d=\"M0,0 L18,9 L0,18 Z\" fill=\"#9cc7ff\"/></marker></defs>");
        for (var group : scene.groups()) {
            var optional = SafeVisualLayout.groupBounds(scene, group);
            if (optional.isEmpty()) {
                continue;
            }
            var bounds = optional.get();
            svg.append("<rect x=\"")
                    .append(bounds.x())
                    .append("\" y=\"")
                    .append(bounds.y())
                    .append("\" width=\"")
                    .append(bounds.width())
                    .append("\" height=\"")
                    .append(bounds.height())
                    .append(
                            "\" rx=\"18\" fill=\"none\" stroke=\"#56738b\" stroke-width=\"3\" stroke-dasharray=\"12 8\"/>");
            if (group.label() != null && !group.label().isBlank()) {
                int top =
                        visible.stream()
                                .filter(element -> group.elementIds().contains(element.id()))
                                .mapToInt(VisualElement::y)
                                .min()
                                .orElseThrow();
                if (top < bounds.y() + 56) {
                    throw invalid();
                }
                text(
                        svg,
                        new VisualElement(
                                "",
                                VisualElementType.ANNOTATION,
                                group.label(),
                                bounds.x() + 12,
                                bounds.y() + 12,
                                bounds.width() - 24,
                                44,
                                0,
                                false,
                                false),
                        false,
                        24,
                        28);
            }
        }
        for (var edge : connections) {
            VisualElement from = byId.get(edge.fromElementId());
            VisualElement to = byId.get(edge.toElementId());
            int[] points = connectionPoints(from, to);
            svg.append("<line x1=\"")
                    .append(points[0])
                    .append("\" y1=\"")
                    .append(points[1])
                    .append("\" x2=\"")
                    .append(points[2])
                    .append("\" y2=\"")
                    .append(points[3])
                    .append(
                            "\" stroke=\"#9cc7ff\" stroke-width=\"6\" marker-end=\"url(#arrowhead)\"/>");
            if (edge.label() != null && !edge.label().isBlank()) {
                var bounds =
                        SafeVisualLayout.relationshipBounds(
                                points[0], points[1], points[2], points[3]);
                if (bounds.width() < 48) {
                    throw invalid();
                }
                svg.append("<rect x=\"")
                        .append(bounds.x())
                        .append("\" y=\"")
                        .append(bounds.y())
                        .append("\" width=\"")
                        .append(bounds.width())
                        .append("\" height=\"72\" rx=\"8\" fill=\"#0b1220\"/>");
                text(
                        svg,
                        new VisualElement(
                                "",
                                VisualElementType.ANNOTATION,
                                edge.label(),
                                bounds.x(),
                                bounds.y(),
                                bounds.width(),
                                bounds.height(),
                                0,
                                false,
                                false),
                        true,
                        20,
                        24);
            }
        }
        for (VisualElement element : visible) {
            if (element.type() == VisualElementType.SHAPE
                    && element.content() == null
                    && (element.width() <= 4 || element.height() <= 4)) {
                if (element.width() <= 4 && element.height() <= 4) {
                    continue;
                }
                boolean vertical = element.height() > element.width();
                svg.append("<line x1=\"")
                        .append(element.x() + (vertical ? element.width() / 2.0 : 0))
                        .append("\" y1=\"")
                        .append(element.y() + (vertical ? 0 : element.height() / 2.0))
                        .append("\" x2=\"")
                        .append(element.x() + (vertical ? element.width() / 2.0 : element.width()))
                        .append("\" y2=\"")
                        .append(
                                element.y()
                                        + (vertical ? element.height() : element.height() / 2.0))
                        .append(
                                "\" stroke=\"#3c526f\" stroke-width=\"2\" stroke-dasharray=\"8 8\"/>");
                continue;
            }
            if (element.type().isTechnicalSymbol()) {
                technicalSymbol(svg, element);
                continue;
            }
            if (element.type() == VisualElementType.CIRCLE) {
                svg.append("<circle cx=\"")
                        .append(element.x() + element.width() / 2.0)
                        .append("\" cy=\"")
                        .append(element.y() + element.height() / 2.0)
                        .append("\" r=\"")
                        .append(Math.min(element.width(), element.height()) / 2.0)
                        .append("\" fill=\"#152944\" stroke=\"#8cdec1\" stroke-width=\"3\"/>");
            } else if (element.type() == VisualElementType.DECISION) {
                svg.append("<polygon points=\"")
                        .append(element.x() + element.width() / 2.0)
                        .append(",")
                        .append(element.y())
                        .append(" ")
                        .append(element.x() + element.width())
                        .append(",")
                        .append(element.y() + element.height() / 2.0)
                        .append(" ")
                        .append(element.x() + element.width() / 2.0)
                        .append(",")
                        .append(element.y() + element.height())
                        .append(" ")
                        .append(element.x())
                        .append(",")
                        .append(element.y() + element.height() / 2.0)
                        .append("\" fill=\"#152944\" stroke=\"#f8d788\" stroke-width=\"3\"/>");
            } else if (element.type() != VisualElementType.TEXT
                    && element.type() != VisualElementType.HEADLINE
                    && element.type() != VisualElementType.ANNOTATION) {
                svg.append("<rect x=\"")
                        .append(element.x())
                        .append("\" y=\"")
                        .append(element.y())
                        .append("\" width=\"")
                        .append(element.width())
                        .append("\" height=\"")
                        .append(element.height())
                        .append("\" rx=\"20\" fill=\"")
                        .append(element.type() == VisualElementType.SHAPE ? "none" : "#152236")
                        .append("\" stroke=\"#3c526f\" stroke-width=\"3\"/>");
            }
            if (element.type() != VisualElementType.BAND
                    && (element.type() != VisualElementType.SHAPE
                            || element.content() != null && !element.content().isBlank())) {
                if (element.type() == VisualElementType.CIRCLE
                        || element.type() == VisualElementType.DECISION) {
                    int insetX, insetY;
                    if (element.type() == VisualElementType.CIRCLE) {
                        int inner = (int) (Math.min(element.width(), element.height()) * 0.66);
                        insetX = (element.width() - inner) / 2;
                        insetY = (element.height() - inner) / 2;
                    } else {
                        insetX = element.width() / 4;
                        insetY = element.height() / 4;
                    }
                    text(
                            svg,
                            new VisualElement(
                                    "",
                                    VisualElementType.TEXT,
                                    element.content(),
                                    element.x() + insetX,
                                    element.y() + insetY,
                                    element.width() - 2 * insetX,
                                    element.height() - 2 * insetY,
                                    0,
                                    false,
                                    false),
                            true);
                } else {
                    text(svg, element, element.type() == VisualElementType.SEMANTIC_NODE);
                }
            }
        }
        for (var graphic : scene.graphics()) {
            if (!graphic.hidden()) {
                SafeVisualGraphicRenderer.append(
                        svg,
                        graphic,
                        scene.durationMillis(),
                        com.imjanghyeog.knowledgeos.visual.domain.VisualGraphic.referenceMillis(
                                scene.graphics(), scene.durationMillis()));
            }
        }
        int effectOrdinal = 0;
        for (var effect : scene.effects()) {
            if (!effect.hidden()) {
                svg.append("<g transform=\"translate(")
                        .append(effect.x())
                        .append(" ")
                        .append(effect.y())
                        .append(")\"><rect width=\"")
                        .append(effect.width())
                        .append("\" height=\"")
                        .append(effect.height())
                        .append("\" fill=\"#0b1220\"/>");
                EffectRenderer.append(
                        svg,
                        EffectRenderer.project(effect),
                        effect.progressAt(
                                com.imjanghyeog.knowledgeos.visual.domain.VisualGraphic
                                        .referenceMillis(scene.graphics(), scene.durationMillis())),
                        "app-effect-" + effectOrdinal++);
                svg.append("</g>");
            }
        }
        for (var simulation : scene.simulations()) {
            if (!simulation.hidden()) {
                svg.append("<g transform=\"translate(")
                        .append(simulation.x())
                        .append(" ")
                        .append(simulation.y())
                        .append(")\">")
                        .append(SimulationRenderer.preview(simulation).svg())
                        .append("</g>");
            }
        }
        for (var chart : scene.charts()) {
            if (!chart.hidden()) {
                svg.append("<g transform=\"translate(")
                        .append(chart.x())
                        .append(" ")
                        .append(chart.y())
                        .append(")\">")
                        .append(VisualChartRenderer.render(chart).svg())
                        .append("</g>");
            }
        }
        svg.append("</svg>");
        String result = svg.toString();
        if (result.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            throw invalid();
        }
        return result;
    }

    private static void technicalSymbol(StringBuilder svg, VisualElement element) {
        double size = Math.min(element.width() * 0.8, element.height() * 0.62);
        double x = element.x() + (element.width() - size) / 2;
        double y = element.y() + element.height() * 0.03;
        String path =
                switch (element.type()) {
                    case BROWSER ->
                            "M8 18 H92 V82 H8 Z M8 34 H92 M16 26 H20 M26 26 H30 M36 26 H40 M24 48 H76 M24 60 H60";
                    case SERVER ->
                            "M16 8 H84 V92 H16 Z M16 36 H84 M16 64 H84 M26 22 H32 M26 50 H32 M26 78 H32 M48 22 H72 M48 50 H72 M48 78 H72";
                    case DATABASE ->
                            "M12 22 C12 4 88 4 88 22 V78 C88 96 12 96 12 78 Z M12 22 C12 40 88 40 88 22 M12 50 C12 68 88 68 88 50";
                    case COOKIE ->
                            "M20 12 H80 V88 H20 Z M30 26 H70 M30 38 H56 M42 56 A8 8 0 1 1 58 56 A8 8 0 1 1 42 56 M50 64 V76";
                    default -> throw invalid();
                };
        String color =
                switch (element.type()) {
                    case BROWSER -> "#9cc7ff";
                    case SERVER -> "#c4adff";
                    case DATABASE -> "#8cdec1";
                    case COOKIE -> "#f8d788";
                    default -> throw invalid();
                };
        svg.append("<g transform=\"translate(")
                .append(x)
                .append(" ")
                .append(y)
                .append(") scale(")
                .append(size / 100)
                .append(")\"><path d=\"")
                .append(path)
                .append("\" fill=\"none\" stroke=\"")
                .append(color)
                .append("\" stroke-width=\"4\" stroke-linejoin=\"round\"/></g>");
        int labelY = element.y() + (int) Math.ceil(element.height() * 0.69);
        text(
                svg,
                new VisualElement(
                        element.id(),
                        VisualElementType.TEXT,
                        element.content(),
                        element.x(),
                        labelY,
                        element.width(),
                        element.height() - (labelY - element.y()),
                        element.layer(),
                        false,
                        false),
                true);
    }

    public static int[] connectionPoints(VisualElement from, VisualElement to) {
        double dx = to.x() + to.width() / 2.0 - from.x() - from.width() / 2.0;
        double dy = to.y() + to.height() / 2.0 - from.y() - from.height() / 2.0;
        double length = Math.hypot(dx, dy);
        double start = boundary(from, dx, dy) + 4 / length;
        double end = 1 - boundary(to, dx, dy) - 8 / length;
        if (!Double.isFinite(start) || !Double.isFinite(end) || start >= end) {
            throw invalid();
        }
        return new int[] {
            (int) Math.round(from.x() + from.width() / 2.0 + dx * start),
            (int) Math.round(from.y() + from.height() / 2.0 + dy * start),
            (int) Math.round(from.x() + from.width() / 2.0 + dx * end),
            (int) Math.round(from.y() + from.height() / 2.0 + dy * end)
        };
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

    static void text(StringBuilder svg, VisualElement element, boolean centered) {
        text(
                svg,
                element,
                centered,
                element.type() == VisualElementType.HEADLINE
                        ? 32
                        : element.type() == VisualElementType.ANNOTATION ? 28 : 8);
    }

    static void text(StringBuilder svg, VisualElement element, boolean centered, int minimumFont) {
        text(
                svg,
                element,
                centered,
                minimumFont,
                element.type() == VisualElementType.HEADLINE
                        ? 52
                        : element.type() == VisualElementType.ANNOTATION ? 28 : 32);
    }

    static void text(
            StringBuilder svg,
            VisualElement element,
            boolean centered,
            int minimumFont,
            int maximumFont) {
        String content = element.content();
        if (content == null || content.isBlank() || content.length() > 500) {
            throw invalid();
        }
        // XML 1.0 character whitelist also rejects isolated UTF-16 surrogate code units.
        if (content.codePoints()
                .anyMatch(
                        value ->
                                !(value == 9
                                        || value == 10
                                        || value == 13
                                        || value >= 32 && value <= 0xd7ff
                                        || value >= 0xe000 && value <= 0xfffd
                                        || value >= 0x10000 && value <= 0x10ffff))) {
            throw invalid();
        }
        String normalized = content.replace("\r\n", "\n").replace('\r', '\n').replace('\t', ' ');
        double longestWord = 0;
        for (String word : normalized.split("(?U)[\\s\\ufeff·/]+")) {
            longestWord = Math.max(longestWord, textUnits(word));
        }
        List<String> lines = List.of();
        int font;
        for (font = maximumFont; font >= minimumFont; font -= 2) {
            double capacity = (element.width() - 8) / (double) font;
            if (capacity
                    < Math.max(
                            1,
                            longestWord
                                    + (normalized
                                                    .replace("\n", "")
                                                    .codePoints()
                                                    .anyMatch(SafeVisualSvgRenderer::isWordBoundary)
                                            ? 1
                                            : 0))) {
                continue;
            }
            lines = wrap(normalized, capacity);
            if ((long) lines.size() * (font + 4) <= element.height() - 8) {
                break;
            }
        }
        if (font < minimumFont) {
            throw invalid();
        }
        svg.append("<text fill=\"")
                .append(element.type() == VisualElementType.ANNOTATION ? "#9eb0c8" : "#e8f1ff")
                .append("\" font-family=\"Arial,sans-serif\" font-size=\"")
                .append(font)
                .append(element.type() == VisualElementType.HEADLINE ? "\" font-weight=\"700" : "")
                .append("\" text-anchor=\"")
                .append(centered ? "middle" : "start")
                .append("\" xml:space=\"preserve\">");
        int y =
                centered
                        ? element.y() + (element.height() - lines.size() * (font + 4)) / 2 + font
                        : element.y() + 4 + font;
        for (String line : lines) {
            int x = centered ? element.x() + element.width() / 2 : element.x() + 4;
            svg.append("<tspan x=\"")
                    .append(x)
                    .append("\" y=\"")
                    .append(y)
                    .append("\">")
                    .append(escape(line))
                    .append("</tspan>");
            y += font + 4;
        }
        svg.append("</text>");
    }

    private static boolean isWordBoundary(int point) {
        return Character.isWhitespace(point)
                || Character.isSpaceChar(point)
                || point == 0x85
                || point == 0xfeff
                || point == '·'
                || point == '/';
    }

    static double textUnits(String text) {
        return text.codePoints().mapToDouble(SafeVisualSvgRenderer::widthUnits).sum();
    }

    private static double widthUnits(int point) {
        if (point > 0xffff) {
            return 1.2;
        }
        if (point < 32 || point > 126) {
            return 1;
        }
        if ("WMwm@#%".indexOf(point) >= 0) {
            return 1;
        }
        if (point >= 'A' && point <= 'Z') {
            return 0.9;
        }
        if (point >= 'a' && point <= 'z' || point >= '0' && point <= '9') {
            return 0.65;
        }
        return 0.7;
    }

    private static List<String> wrap(String text, double capacity) {
        List<String> lines = new ArrayList<>();
        for (String paragraph : text.split("\n", -1)) {
            int[] points = paragraph.codePoints().toArray();
            if (points.length == 0) {
                lines.add("");
            }
            for (int offset = 0; offset < points.length; ) {
                int length = 0;
                double width = 0;
                while (offset + length < points.length
                        && width + widthUnits(points[offset + length]) <= capacity + 0.000001) {
                    width += widthUnits(points[offset + length]);
                    length++;
                }
                if (length == 0) {
                    throw invalid();
                }
                if (offset + length < points.length) {
                    for (int index = length - 1; index >= 0; index--) {
                        if (isWordBoundary(points[offset + index])) {
                            length = index + 1;
                            break;
                        }
                    }
                }
                lines.add(new String(points, offset, length));
                offset += length;
            }
        }
        return lines;
    }

    private static String escape(String value) {
        return value.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&apos;");
    }

    private static VisualExplanationException invalid() {
        return new VisualExplanationException(
                VisualExplanationErrorCode.INVALID_STRUCTURE,
                "Scene exceeds safe static export constraints");
    }
}
