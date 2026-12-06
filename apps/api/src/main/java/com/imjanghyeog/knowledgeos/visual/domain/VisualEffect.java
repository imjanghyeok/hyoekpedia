package com.imjanghyeog.knowledgeos.visual.domain;

import java.util.List;
import java.util.Set;

/** App-owned graphics. Only PLAYGROUND accepts bounded plain source for the isolated Worker VM. */
@io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffect")
public record VisualEffect(
        String id,
        Kind kind,
        int x,
        int y,
        int width,
        int height,
        String title,
        boolean locked,
        boolean hidden,
        Interpolation interpolation,
        Double parallax,
        @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 20) List<Keyframe> keyframes,
        PathConfig path,
        MorphConfig morph,
        ParticlesConfig particles,
        TypographyConfig typography,
        LinesConfig lines,
        CompareConfig compare,
        SpaceConfig space,
        PlaygroundConfig playground) {
    public enum Kind {
        PATH_DRAW,
        MORPH,
        PARTICLES,
        KINETIC_TEXT,
        TERMINAL,
        CODE_HIGHLIGHT,
        BEFORE_AFTER,
        SCENE_3D,
        PLAYGROUND;

        @com.fasterxml.jackson.annotation.JsonCreator
        public static Kind read(Object value) {
            if (!(value instanceof String text)) {
                throw invalid();
            }
            try {
                return valueOf(text);
            } catch (IllegalArgumentException failure) {
                throw invalid();
            }
        }
    }

    public enum Interpolation {
        LINEAR,
        STEP;

        @com.fasterxml.jackson.annotation.JsonCreator
        public static Interpolation read(Object value) {
            if (!(value instanceof String text)) {
                throw invalid();
            }
            try {
                return valueOf(text);
            } catch (IllegalArgumentException failure) {
                throw invalid();
            }
        }
    }

    public enum Shape {
        RECT,
        CIRCLE,
        TRIANGLE,
        DIAMOND;

        @com.fasterxml.jackson.annotation.JsonCreator
        public static Shape read(Object value) {
            if (!(value instanceof String text)) {
                throw invalid();
            }
            try {
                return valueOf(text);
            } catch (IllegalArgumentException failure) {
                throw invalid();
            }
        }
    }

    public enum Color {
        CYAN,
        GOLD,
        PURPLE,
        GREEN;

        @com.fasterxml.jackson.annotation.JsonCreator
        public static Color read(Object value) {
            if (!(value instanceof String text)) {
                throw invalid();
            }
            try {
                return valueOf(text);
            } catch (IllegalArgumentException failure) {
                throw invalid();
            }
        }
    }

    public enum Mode {
        ROTATE,
        EXPLODE,
        ISOMETRIC;

        @com.fasterxml.jackson.annotation.JsonCreator
        public static Mode read(Object value) {
            if (!(value instanceof String text)) {
                throw invalid();
            }
            try {
                return valueOf(text);
            } catch (IllegalArgumentException failure) {
                throw invalid();
            }
        }
    }

    public enum SolidShape {
        BOX,
        SPHERE;

        @com.fasterxml.jackson.annotation.JsonCreator
        public static SolidShape read(Object value) {
            if (!(value instanceof String text)) {
                throw invalid();
            }
            try {
                return valueOf(text);
            } catch (IllegalArgumentException failure) {
                throw invalid();
            }
        }
    }

    public VisualEffect(
            String id,
            Kind kind,
            int x,
            int y,
            int width,
            int height,
            String title,
            boolean locked,
            boolean hidden,
            Interpolation interpolation,
            Double parallax,
            List<Keyframe> keyframes,
            PathConfig path,
            MorphConfig morph,
            ParticlesConfig particles,
            TypographyConfig typography,
            LinesConfig lines,
            CompareConfig compare,
            SpaceConfig space) {
        this(
                id,
                kind,
                x,
                y,
                width,
                height,
                title,
                locked,
                hidden,
                interpolation,
                parallax,
                keyframes,
                path,
                morph,
                particles,
                typography,
                lines,
                compare,
                space,
                null);
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectPlaygroundConfig")
    public record PlaygroundConfig(
            @io.swagger.v3.oas.annotations.media.Schema(maxLength = 4096) String source) {
        public PlaygroundConfig {
            if (source == null || source.isBlank()) {
                throw invalid();
            }
            VisualText.validate(source, 4096);
        }

        @com.fasterxml.jackson.annotation.JsonCreator
        public static PlaygroundConfig read(java.util.Map<String, Object> values) {
            if (values == null
                    || values.size() != 1
                    || !(values.get("source") instanceof String text)) {
                throw invalid();
            }
            return new PlaygroundConfig(text);
        }
    }

    public VisualEffect {
        plain(id, 100);
        plain(title, 80);
        interpolation = interpolation == null ? Interpolation.LINEAR : interpolation;
        parallax = parallax == null ? 0.0 : parallax;
        if (kind == null
                || x < 0
                || y < 0
                || width < 480
                || height < 320
                || (long) x + width > 1080
                || (long) y + height > 1920
                || !bounded(parallax, -0.1, 0.1)) {
            throw invalid();
        }
        keyframes = list(keyframes, 20, false);
        double previous = -1;
        for (var frame : keyframes) {
            if (frame.timeMillis() <= previous) {
                throw invalid();
            }
            previous = frame.timeMillis();
        }
        if (keyframes.getFirst().timeMillis() != 0
                || (kind == Kind.PATH_DRAW ? path == null : path != null)
                || (kind == Kind.MORPH ? morph == null : morph != null)
                || (kind == Kind.PARTICLES ? particles == null : particles != null)
                || (kind == Kind.KINETIC_TEXT ? typography == null : typography != null)
                || (Set.of(Kind.TERMINAL, Kind.CODE_HIGHLIGHT).contains(kind)
                        ? lines == null
                        : lines != null)
                || (kind == Kind.BEFORE_AFTER ? compare == null : compare != null)
                || (kind == Kind.SCENE_3D ? space == null : space != null)
                || (kind == Kind.PLAYGROUND ? playground == null : playground != null)) {
            throw invalid();
        }
        if (lines != null && height < 112 + lines.text().size() * 28) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectKeyframe")
    public record Keyframe(Double timeMillis, Double progress) {
        public Keyframe {
            if (!VisualSimulation.integer(timeMillis, 0, 60000) || !bounded(progress, 0, 1)) {
                throw invalid();
            }
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectPoint")
    public record Point(Double x, Double y) {
        public Point {
            if (!bounded(x, 0, 1) || !bounded(y, 0, 1)) {
                throw invalid();
            }
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectPathConfig")
    public record PathConfig(
            @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 32) List<Point> points,
            Color color) {
        public PathConfig {
            points = list(points, 32, false);
            Point first = points.getFirst();
            if (points.size() < 2
                    || color == null
                    || points.stream().allMatch(point -> point.equals(first))) {
                throw invalid();
            }
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectMorphConfig")
    public record MorphConfig(Shape from, Shape to, Color color) {
        public MorphConfig {
            if (from == null || to == null || color == null) {
                throw invalid();
            }
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectParticle")
    public record Particle(Point from, Point to, Double start, Double end, Color color) {
        public Particle {
            interval(from, to, start, end, color);
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectParticlesConfig")
    public record ParticlesConfig(
            @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 32) List<Particle> items) {
        public ParticlesConfig {
            items = list(items, 32, false);
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectTextMove")
    public record TextMove(
            String text, Point from, Point to, Double start, Double end, Color color) {
        public TextMove {
            plain(text, 12);
            interval(from, to, start, end, color);
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectTypographyConfig")
    public record TypographyConfig(
            @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 6) List<TextMove> items) {
        public TypographyConfig {
            items = list(items, 6, false);
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectLinesConfig")
    public record LinesConfig(
            @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 16) List<String> text) {
        public LinesConfig {
            text = list(text, 16, false);
            text.forEach(
                    line -> {
                        if (line.length() > 80
                                || line.indexOf('\n') >= 0
                                || line.indexOf('\r') >= 0) {
                            throw invalid();
                        }
                        VisualText.validate(line, 80);
                    });
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectMark")
    public record Mark(
            String label, Shape shape, Color color, Point position, Double width, Double height) {
        public Mark {
            plain(label, 12);
            if (shape == null
                    || color == null
                    || position == null
                    || !bounded(width, 0.05, 1)
                    || !bounded(height, 0.05, 1)
                    || position.x() + width > 1
                    || position.y() + height > 1) {
                throw invalid();
            }
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectCompareConfig")
    public record CompareConfig(
            @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 16) List<Mark> before,
            @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 16) List<Mark> after) {
        public CompareConfig {
            before = list(before, 16, false);
            after = list(after, 16, false);
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectVector")
    public record Vector(Double x, Double y, Double z) {
        public Vector {
            if (!bounded(x, -100, 100) || !bounded(y, -100, 100) || !bounded(z, -100, 100)) {
                throw invalid();
            }
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectSolid")
    public record Solid(
            String label,
            SolidShape shape,
            Color color,
            Vector position,
            Vector separation,
            Double width,
            Double height,
            Double depth) {
        public Solid {
            plain(label, 12);
            if (shape == null
                    || color == null
                    || position == null
                    || separation == null
                    || !bounded(width, 1, 40)
                    || !bounded(height, 1, 40)
                    || !bounded(depth, 1, 40)
                    || shape == SolidShape.SPHERE
                            && (!width.equals(height) || !width.equals(depth))) {
                throw invalid();
            }
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectCamera")
    public record Camera(Double yaw, Double pitch, Double zoom) {
        public Camera {
            if (!bounded(yaw, -180, 180) || !bounded(pitch, -80, 80) || !bounded(zoom, 0.5, 2)) {
                throw invalid();
            }
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualEffectSpaceConfig")
    public record SpaceConfig(
            Mode mode,
            @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 16) List<Solid> objects,
            Camera from,
            Camera to) {
        public SpaceConfig {
            objects = list(objects, 16, false);
            if (mode == null || from == null || to == null) {
                throw invalid();
            }
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void extra(String key, Object value) {
            throw invalid();
        }
    }

    public double progressAt(long millis) {
        var previous = keyframes.getFirst();
        for (var next : keyframes.subList(1, keyframes.size())) {
            if (millis < next.timeMillis()) {
                double t =
                        Math.max(
                                0,
                                Math.min(
                                        1,
                                        (millis - previous.timeMillis())
                                                / (next.timeMillis() - previous.timeMillis())));
                return interpolation == Interpolation.STEP
                        ? previous.progress()
                        : previous.progress() + (next.progress() - previous.progress()) * t;
            }
            previous = next;
        }
        return previous.progress();
    }

    @com.fasterxml.jackson.annotation.JsonAnySetter
    public void extra(String key, Object value) {
        throw invalid();
    }

    private static void interval(Point from, Point to, Double start, Double end, Color color) {
        if (from == null
                || to == null
                || color == null
                || !bounded(start, 0, 1)
                || !bounded(end, 0, 1)
                || start >= end) {
            throw invalid();
        }
    }

    private static boolean bounded(Double value, double min, double max) {
        return value != null && Double.isFinite(value) && value >= min && value <= max;
    }

    private static void plain(String text, int max) {
        if (text == null || text.isBlank() || text.indexOf('\n') >= 0 || text.indexOf('\r') >= 0) {
            throw invalid();
        }
        VisualText.validate(text, max);
    }

    private static <T> List<T> list(List<T> values, int max, boolean empty) {
        if (values == null
                || values.size() > max
                || !empty && values.isEmpty()
                || values.stream().anyMatch(value -> value == null)) {
            throw invalid();
        }
        return List.copyOf(values);
    }

    private static VisualExplanationException invalid() {
        return new VisualExplanationException(
                VisualExplanationErrorCode.INVALID_STRUCTURE, "Invalid bounded visual effect");
    }
}
