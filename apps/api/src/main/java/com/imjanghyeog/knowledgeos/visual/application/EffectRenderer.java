package com.imjanghyeog.knowledgeos.visual.application;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import com.imjanghyeog.knowledgeos.visual.domain.VisualEffect;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElement;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElementType;

/** Fixed primitives from bounded numeric data. No authored SVG is inserted. */
public final class EffectRenderer {
    private EffectRenderer() {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualReviewedEffect")
    public record Projection(
            VisualEffect.Kind kind,
            int x,
            int y,
            int width,
            int height,
            String title,
            VisualEffect.Interpolation interpolation,
            Double parallax,
            List<VisualEffect.Keyframe> keyframes,
            VisualEffect.PathConfig path,
            VisualEffect.MorphConfig morph,
            VisualEffect.ParticlesConfig particles,
            VisualEffect.TypographyConfig typography,
            VisualEffect.LinesConfig lines,
            VisualEffect.CompareConfig compare,
            VisualEffect.SpaceConfig space,
            VisualEffect.PlaygroundConfig playground) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectPreview")
    public record Preview(String svg, Projection effect, Frame frame) {}

    public record XY(double x, double y) {}

    public record Primitive(
            String kind,
            List<XY> points,
            String text,
            String color,
            int font,
            double opacity,
            double clipLeft,
            double clipRight) {}

    public record Frame(double progress, List<Primitive> primitives) {}

    public static Projection project(VisualEffect effect) {
        var result =
                new Projection(
                        effect.kind(),
                        effect.x(),
                        effect.y(),
                        effect.width(),
                        effect.height(),
                        effect.title(),
                        effect.interpolation(),
                        effect.parallax(),
                        effect.keyframes(),
                        effect.path(),
                        effect.morph(),
                        effect.particles(),
                        effect.typography(),
                        effect.lines(),
                        effect.compare(),
                        effect.space(),
                        effect.playground());
        frame(result, 0, null);
        frame(result, 1, null);
        return result;
    }

    public static Preview preview(VisualEffect effect, long millis) {
        var projection = project(effect);
        var out = new StringBuilder("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 ");
        out.append(effect.width())
                .append(" ")
                .append(effect.height())
                .append("\" width=\"")
                .append(effect.width())
                .append("\" height=\"")
                .append(effect.height())
                .append("\"><rect width=\"100%\" height=\"100%\" fill=\"#0b1220\"/>");
        append(out, projection, effect.progressAt(millis), "app-preview-effect");
        out.append("</svg>");
        return new Preview(
                out.toString(), projection, frame(projection, effect.progressAt(millis), null));
    }

    public static void append(
            StringBuilder out, Projection effect, double progress, String prefix) {
        var frame = frame(effect, progress, null);
        SafeVisualSvgRenderer.text(
                out,
                new VisualElement(
                        "",
                        VisualElementType.HEADLINE,
                        effect.title(),
                        20,
                        12,
                        effect.width() - 40,
                        68,
                        0,
                        false,
                        false),
                false,
                16,
                28);
        int i = 0;
        out.append("<defs><clipPath id=\"")
                .append(prefix)
                .append("-all\"><rect x=\"0\" y=\"84\" width=\"")
                .append(effect.width())
                .append("\" height=\"")
                .append(effect.height() - 84)
                .append("\"/></clipPath></defs>")
                .append("<g clip-path=\"url(#")
                .append(prefix)
                .append("-all)\">");
        for (var primitive : frame.primitives()) {
            String id = prefix + "-" + i++;
            out.append("<defs><clipPath id=\"")
                    .append(id)
                    .append("\"><rect x=\"")
                    .append(primitive.clipLeft())
                    .append("\" y=\"84\" width=\"")
                    .append(Math.max(0, primitive.clipRight() - primitive.clipLeft()))
                    .append("\" height=\"")
                    .append(effect.height() - 84)
                    .append("\"/></clipPath></defs><g clip-path=\"url(#")
                    .append(id)
                    .append(")\" opacity=\"")
                    .append(primitive.opacity())
                    .append("\">");
            if (primitive.kind().equals("TEXT") || primitive.kind().equals("CODE")) {
                XY p = primitive.points().getFirst();
                if (effect.kind() == VisualEffect.Kind.SCENE_3D) {
                    double labelWidth =
                            SafeVisualSvgRenderer.textUnits(primitive.text()) * primitive.font()
                                    + 12;
                    out.append("<rect x=\"")
                            .append(p.x() - labelWidth / 2)
                            .append("\" y=\"")
                            .append(p.y() - primitive.font() - 3)
                            .append("\" width=\"")
                            .append(labelWidth)
                            .append("\" height=\"")
                            .append(primitive.font() + 8)
                            .append("\" rx=\"4\" fill=\"#0b1220\"/>");
                }
                out.append("<text x=\"")
                        .append(p.x())
                        .append("\" y=\"")
                        .append(p.y())
                        .append("\" fill=\"")
                        .append(primitive.color())
                        .append("\" xml:space=\"preserve\" font-family=\"")
                        .append(primitive.kind().equals("CODE") ? "monospace" : "Arial,sans-serif")
                        .append("\" font-size=\"")
                        .append(primitive.font())
                        .append("\" text-anchor=\"")
                        .append(primitive.kind().equals("CODE") ? "start" : "middle")
                        .append("\">")
                        .append(xml(primitive.text()))
                        .append("</text>");
            } else {
                boolean line = primitive.kind().equals("LINE");
                out.append(line ? "<polyline points=\"" : "<polygon points=\"");
                for (var point : primitive.points()) {
                    out.append(point.x()).append(",").append(point.y()).append(" ");
                }
                out.append("\" fill=\"")
                        .append(line ? "none" : primitive.color())
                        .append("\" stroke=\"")
                        .append(line ? primitive.color() : "#0b1220")
                        .append("\" stroke-width=\"")
                        .append(line ? 4 : 1.5)
                        .append("\"/>");
            }
            out.append("</g>");
        }
        out.append("</g>");
        if (out.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8).length
                > SafeVisualSvgRenderer.MAX_BYTES) {
            throw SimulationEngine.invalid();
        }
    }

    public static Frame frame(Projection effect, double progress, VisualEffect.Camera camera) {
        if (!Double.isFinite(progress) || progress < 0 || progress > 1) {
            throw SimulationEngine.invalid();
        }
        var builder = new Builder(effect, progress);
        switch (effect.kind()) {
            case PLAYGROUND -> builder.playground();
            case PATH_DRAW -> builder.path();
            case MORPH -> builder.morph();
            case PARTICLES -> builder.particles();
            case KINETIC_TEXT -> builder.typography();
            case TERMINAL, CODE_HIGHLIGHT -> builder.lines();
            case BEFORE_AFTER -> builder.compare();
            case SCENE_3D -> builder.space(camera);
        }
        double drift = effect.parallax() * (effect.height() - 112) * (progress - 0.5);
        var primitives =
                builder.items.stream()
                        .map(
                                p ->
                                        new Primitive(
                                                p.kind(),
                                                p.points().stream()
                                                        .map(
                                                                point ->
                                                                        new XY(
                                                                                point.x(),
                                                                                (p.kind()
                                                                                                        .equals(
                                                                                                                "TEXT")
                                                                                                || p.kind()
                                                                                                        .equals(
                                                                                                                "CODE"))
                                                                                        ? Math.max(
                                                                                                84
                                                                                                        + p
                                                                                                                .font()
                                                                                                        + 4,
                                                                                                Math
                                                                                                        .min(
                                                                                                                effect
                                                                                                                                .height()
                                                                                                                        - 16,
                                                                                                                point
                                                                                                                                .y()
                                                                                                                        + drift))
                                                                                        : point.y()
                                                                                                + drift))
                                                        .toList(),
                                                p.text(),
                                                p.color(),
                                                p.font(),
                                                p.opacity(),
                                                p.clipLeft(),
                                                p.clipRight()))
                        .toList();
        return new Frame(progress, primitives);
    }

    private static final class Builder {
        private final Projection effect;
        private final double progress;
        private final double width;
        private final double height;
        private final List<Primitive> items = new ArrayList<>();

        private Builder(Projection effect, double progress) {
            this.effect = effect;
            this.progress = progress;
            this.width = effect.width() - 48;
            this.height = effect.height() - 112;
        }

        private XY point(VisualEffect.Point point) {
            return new XY(24 + point.x() * width, 96 + point.y() * height);
        }

        private void primitive(String kind, List<XY> points, String color, double opacity) {
            items.add(
                    new Primitive(
                            kind, List.copyOf(points), "", color, 0, opacity, 0, effect.width()));
        }

        private void playground() {
            String[] rows =
                    effect.playground().source().split("\\r\\n|\\r|\\n|\\u2028|\\u2029", -1);
            int count = Math.min(16, Math.min(rows.length, (int) height / 28));
            for (int i = 0; i < count; i++) {
                String prefix = (i + 1) + " ";
                String value = rows[i].replace("\t", "    ");
                var line = new StringBuilder(prefix);
                double limit = width / 16 - 1;
                int at = 0;
                while (at < value.length()) {
                    int cp = value.codePointAt(at);
                    String next = new String(Character.toChars(cp));
                    if (SafeVisualSvgRenderer.textUnits(line + next) > limit) {
                        break;
                    }
                    line.append(next);
                    at += Character.charCount(cp);
                }
                if (at < value.length()) {
                    line.append("\u2026");
                }
                int font =
                        Math.min(
                                24,
                                (int)
                                        Math.floor(
                                                width
                                                        / Math.max(
                                                                1,
                                                                SafeVisualSvgRenderer.textUnits(
                                                                        line.toString()))));
                items.add(
                        new Primitive(
                                "CODE",
                                List.of(new XY(24, 112 + i * 28)),
                                line.toString(),
                                "#e8f1ff",
                                font,
                                1,
                                0,
                                effect.width()));
            }
        }

        private void text(
                String value, double x, double y, double available, double opacity, String color) {
            int size =
                    Math.min(
                            24,
                            (int)
                                    Math.floor(
                                            available
                                                    / Math.max(
                                                            1,
                                                            SafeVisualSvgRenderer.textUnits(
                                                                    value))));
            if (size < 12) {
                throw SimulationEngine.invalid();
            }
            items.add(
                    new Primitive(
                            "TEXT",
                            List.of(new XY(x, y)),
                            value,
                            color,
                            size,
                            opacity,
                            0,
                            effect.width()));
        }

        private void path() {
            var points = effect.path().points().stream().map(this::point).toList();
            primitive("LINE", points, color(effect.path().color()), 0.2);
            double length = 0;
            for (int i = 1; i < points.size(); i++) {
                length += distance(points.get(i - 1), points.get(i));
            }
            var visible = new ArrayList<XY>();
            visible.add(points.getFirst());
            double remaining = progress * length;
            for (int i = 1; i < points.size(); i++) {
                double segment = distance(points.get(i - 1), points.get(i));
                if (remaining < segment) {
                    visible.add(
                            lerp(
                                    points.get(i - 1),
                                    points.get(i),
                                    segment == 0 ? 0 : remaining / segment));
                    break;
                }
                visible.add(points.get(i));
                remaining -= segment;
            }
            if (visible.size() > 1) {
                primitive("LINE", visible, color(effect.path().color()), 1);
            }
        }

        private void morph() {
            var from =
                    contour(
                            effect.morph().from(),
                            effect.width() / 2.0,
                            96 + height / 2,
                            width * 0.3,
                            height * 0.4);
            var to =
                    contour(
                            effect.morph().to(),
                            effect.width() / 2.0,
                            96 + height / 2,
                            width * 0.3,
                            height * 0.4);
            var points = new ArrayList<XY>();
            for (int i = 0; i < from.size(); i++) {
                points.add(lerp(from.get(i), to.get(i), progress));
            }
            primitive("POLYGON", points, color(effect.morph().color()), 1);
        }

        private void particles() {
            for (var particle : effect.particles().items()) {
                XY from = point(particle.from()), to = point(particle.to());
                primitive("LINE", List.of(from, to), color(particle.color()), 0.16);
                XY at = lerp(from, to, interval(progress, particle.start(), particle.end()));
                primitive(
                        "POLYGON",
                        contour(VisualEffect.Shape.CIRCLE, at.x(), at.y(), 7, 7),
                        color(particle.color()),
                        progress < particle.start() ? 0.2 : 1);
            }
        }

        private void typography() {
            for (var move : effect.typography().items()) {
                XY at =
                        lerp(
                                point(move.from()),
                                point(move.to()),
                                interval(progress, move.start(), move.end()));
                text(
                        move.text(),
                        Math.max(100, Math.min(effect.width() - 100, at.x())),
                        Math.max(120, Math.min(effect.height() - 24, at.y())),
                        Math.min(width, 192),
                        progress < move.start() ? 0.2 : 1,
                        color(move.color()));
            }
        }

        private void lines() {
            var lines = effect.lines().text();
            int visible =
                    effect.kind() == VisualEffect.Kind.TERMINAL
                            ? (int) Math.ceil(progress * lines.size())
                            : lines.size();
            int active = Math.min(lines.size() - 1, (int) (progress * lines.size()));
            for (int i = 0; i < visible; i++) {
                double y = 112 + i * 28;
                if (effect.kind() == VisualEffect.Kind.CODE_HIGHLIGHT && active == i) {
                    primitive(
                            "POLYGON",
                            List.of(
                                    new XY(24, y - 22),
                                    new XY(effect.width() - 24, y - 22),
                                    new XY(effect.width() - 24, y + 6),
                                    new XY(24, y + 6)),
                            "#33445c",
                            1);
                }
                String value = (i + 1) + "  " + lines.get(i);
                int font =
                        Math.min(
                                24,
                                (int)
                                        Math.floor(
                                                width
                                                        / Math.max(
                                                                1,
                                                                SafeVisualSvgRenderer.textUnits(
                                                                        value))));
                if (font < 16) {
                    throw SimulationEngine.invalid();
                }
                items.add(
                        new Primitive(
                                "TEXT",
                                List.of(new XY(effect.width() / 2.0, y)),
                                value,
                                "#e8f1ff",
                                font,
                                effect.kind() == VisualEffect.Kind.CODE_HIGHLIGHT && i != active
                                        ? 0.65
                                        : 1,
                                0,
                                effect.width()));
            }
        }

        private void compare() {
            double split = 24 + width * progress;
            marks(effect.compare().before(), split, effect.width());
            marks(effect.compare().after(), 0, split);
            primitive(
                    "LINE",
                    List.of(new XY(split, 96), new XY(split, effect.height() - 16)),
                    "#f1c875",
                    1);
        }

        private void marks(List<VisualEffect.Mark> marks, double left, double right) {
            for (var mark : marks) {
                XY p = point(mark.position());
                double w = mark.width() * width, h = mark.height() * height;
                var shape = contour(mark.shape(), p.x() + w / 2, p.y() + h / 2, w / 2, h / 2);
                items.add(
                        new Primitive(
                                "POLYGON", shape, "", color(mark.color()), 0, 1, left, right));
                double labelWidth =
                        mark.shape() == VisualEffect.Shape.CIRCLE
                                ? Math.min(w, h)
                                : mark.shape() == VisualEffect.Shape.TRIANGLE
                                        ? w * 0.5
                                        : mark.shape() == VisualEffect.Shape.DIAMOND ? w * 0.7 : w;
                int font =
                        Math.min(
                                24,
                                (int)
                                        Math.floor(
                                                (labelWidth - 8)
                                                        / Math.max(
                                                                1,
                                                                SafeVisualSvgRenderer.textUnits(
                                                                        mark.label()))));
                if (font < 12 || h < font + 8) {
                    throw SimulationEngine.invalid();
                }
                items.add(
                        new Primitive(
                                "TEXT",
                                List.of(new XY(p.x() + w / 2, p.y() + h / 2 + font / 3.0)),
                                mark.label(),
                                "#0b1220",
                                font,
                                1,
                                left,
                                right));
            }
        }

        private record World(double x, double y, double z) {}

        private record Face(List<XY> points, double depth, String color, double opacity) {}

        private void space(VisualEffect.Camera override) {
            var space = effect.space();
            double yaw =
                    space.mode() == VisualEffect.Mode.ISOMETRIC
                            ? 45
                            : mix(space.from().yaw(), space.to().yaw(), progress);
            double pitch =
                    space.mode() == VisualEffect.Mode.ISOMETRIC
                            ? 35.264
                            : mix(space.from().pitch(), space.to().pitch(), progress);
            double zoom = mix(space.from().zoom(), space.to().zoom(), progress);
            if (override != null) {
                yaw = override.yaw();
                pitch = override.pitch();
                zoom = override.zoom();
            }
            double cy = Math.cos(Math.toRadians(yaw)), sy = Math.sin(Math.toRadians(yaw));
            double cp = Math.cos(Math.toRadians(pitch)), sp = Math.sin(Math.toRadians(pitch));
            double radius =
                    space.objects().stream()
                            .mapToDouble(
                                    solid ->
                                            Math.sqrt(
                                                            solid.position().x()
                                                                            * solid.position().x()
                                                                    + solid.position().y()
                                                                            * solid.position().y()
                                                                    + solid.position().z()
                                                                            * solid.position().z())
                                                    + (space.mode() == VisualEffect.Mode.EXPLODE
                                                            ? Math.sqrt(
                                                                    solid.separation().x()
                                                                                    * solid.separation()
                                                                                            .x()
                                                                            + solid.separation().y()
                                                                                    * solid.separation()
                                                                                            .y()
                                                                            + solid.separation().z()
                                                                                    * solid.separation()
                                                                                            .z())
                                                            : 0)
                                                    + Math.sqrt(
                                                                    solid.width() * solid.width()
                                                                            + solid.height()
                                                                                    * solid.height()
                                                                            + solid.depth()
                                                                                    * solid.depth())
                                                            / 2)
                            .max()
                            .orElse(1);
            double scale = Math.min(width, height) / (2 * radius + 48) * zoom;
            var faces = new ArrayList<Face>();
            var labels = new ArrayList<Primitive>();
            for (var solid : space.objects()) {
                double t = space.mode() == VisualEffect.Mode.EXPLODE ? progress : 0;
                double x = solid.position().x() + solid.separation().x() * t;
                double y = solid.position().y() + solid.separation().y() * t;
                double z = solid.position().z() + solid.separation().z() * t;
                var center = rotate(new World(x, y, z), cy, sy, cp, sp);
                XY at =
                        new XY(
                                effect.width() / 2.0 + center.x() * scale,
                                96 + height / 2 - center.y() * scale);
                if (solid.shape() == VisualEffect.SolidShape.SPHERE) {
                    faces.add(
                            new Face(
                                    contour(
                                            VisualEffect.Shape.CIRCLE,
                                            at.x(),
                                            at.y(),
                                            solid.width() / 2 * scale,
                                            solid.width() / 2 * scale),
                                    center.z(),
                                    color(solid.color()),
                                    1));
                } else {
                    var vertices = new ArrayList<World>();
                    for (int i = 0; i < 8; i++) {
                        vertices.add(
                                rotate(
                                        new World(
                                                x + (i % 2 == 0 ? -1 : 1) * solid.width() / 2,
                                                y + (i / 2 % 2 == 0 ? -1 : 1) * solid.height() / 2,
                                                z + (i / 4 == 0 ? -1 : 1) * solid.depth() / 2),
                                        cy,
                                        sy,
                                        cp,
                                        sp));
                    }
                    int[][] sides = {
                        {0, 1, 3, 2},
                        {4, 5, 7, 6},
                        {0, 1, 5, 4},
                        {2, 3, 7, 6},
                        {0, 2, 6, 4},
                        {1, 3, 7, 5}
                    };
                    for (int[] side : sides) {
                        var points = new ArrayList<XY>();
                        double depth = 0;
                        for (int index : side) {
                            var v = vertices.get(index);
                            depth += v.z();
                            points.add(
                                    new XY(
                                            effect.width() / 2.0 + v.x() * scale,
                                            96 + height / 2 - v.y() * scale));
                        }
                        faces.add(
                                new Face(
                                        points,
                                        depth / 4,
                                        color(solid.color()),
                                        0.65 + 0.05 * faces.size() % 0.3));
                    }
                }
                labels.add(
                        new Primitive(
                                "TEXT",
                                List.of(
                                        new XY(
                                                Math.max(
                                                        150,
                                                        Math.min(effect.width() - 150, at.x())),
                                                Math.max(
                                                        120,
                                                        Math.min(
                                                                effect.height() - 24,
                                                                at.y() - 18)))),
                                solid.label(),
                                "#e8f1ff",
                                24,
                                1,
                                0,
                                effect.width()));
            }
            faces.sort(Comparator.comparingDouble(Face::depth));
            faces.forEach(
                    face -> primitive("POLYGON", face.points(), face.color(), face.opacity()));
            items.addAll(labels);
        }

        private static World rotate(World p, double cy, double sy, double cp, double sp) {
            double x = p.x() * cy + p.z() * sy, z = -p.x() * sy + p.z() * cy;
            return new World(x, p.y() * cp - z * sp, p.y() * sp + z * cp);
        }
    }

    public static List<XY> contour(
            VisualEffect.Shape shape, double x, double y, double rx, double ry) {
        var points = new ArrayList<XY>();
        if (shape == VisualEffect.Shape.CIRCLE) {
            double radius = Math.min(rx, ry);
            rx = radius;
            ry = radius;
        }
        for (int i = 0; i < 32; i++) {
            double angle = i * Math.PI * 2 / 32, c = Math.cos(angle), s = Math.sin(angle), r;
            r =
                    switch (shape) {
                        case CIRCLE -> 1;
                        case RECT -> 1 / Math.max(Math.abs(c), Math.abs(s));
                        case DIAMOND -> 1 / (Math.abs(c) + Math.abs(s));
                        case TRIANGLE -> triangleRadius(c, s);
                    };
            points.add(new XY(x + c * r * rx, y + s * r * ry));
        }
        return List.copyOf(points);
    }

    private static double triangleRadius(double x, double y) {
        double[][] v = {{0, -1}, {1, 1}, {-1, 1}};
        double best = Double.POSITIVE_INFINITY;
        for (int i = 0; i < 3; i++) {
            double ax = v[i][0],
                    ay = v[i][1],
                    dx = v[(i + 1) % 3][0] - ax,
                    dy = v[(i + 1) % 3][1] - ay;
            double divisor = x * dy - y * dx;
            if (Math.abs(divisor) < 1e-12) {
                continue;
            }
            double radius = (ax * dy - ay * dx) / divisor, t = (ax * y - ay * x) / divisor;
            if (radius >= 0 && t >= -1e-9 && t <= 1 + 1e-9) {
                best = Math.min(best, radius);
            }
        }
        return best;
    }

    private static String color(VisualEffect.Color color) {
        return switch (color) {
            case GOLD -> "#f1c875";
            case PURPLE -> "#c5a1f3";
            case GREEN -> "#81d8b7";
            case CYAN -> "#8bd3ff";
        };
    }

    private static double distance(XY a, XY b) {
        return Math.hypot(b.x() - a.x(), b.y() - a.y());
    }

    private static XY lerp(XY a, XY b, double t) {
        return new XY(mix(a.x(), b.x(), t), mix(a.y(), b.y(), t));
    }

    private static double mix(double a, double b, double t) {
        return a + (b - a) * t;
    }

    private static double interval(double p, double start, double end) {
        return Math.max(0, Math.min(1, (p - start) / (end - start)));
    }

    private static String xml(String s) {
        return s.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&apos;");
    }
}
