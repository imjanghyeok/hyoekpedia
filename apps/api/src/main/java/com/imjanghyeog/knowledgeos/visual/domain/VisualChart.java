package com.imjanghyeog.knowledgeos.visual.domain;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/** Bounded data and meaning, never chart-library options, styles, paths or scripts. */
@io.swagger.v3.oas.annotations.media.Schema(name = "VisualDataChart")
public record VisualChart(
        @io.swagger.v3.oas.annotations.media.Schema(minLength = 1, maxLength = 100) String id,
        Kind kind,
        int x,
        int y,
        int width,
        int height,
        @io.swagger.v3.oas.annotations.media.Schema(minLength = 1, maxLength = 80) String title,
        @io.swagger.v3.oas.annotations.media.Schema(maxLength = 40) String xLabel,
        @io.swagger.v3.oas.annotations.media.Schema(maxLength = 40) String yLabel,
        @io.swagger.v3.oas.annotations.media.Schema(maxLength = 40) String unit,
        @io.swagger.v3.oas.annotations.media.Schema(maxLength = 500) String conditions,
        DataOrigin dataOrigin,
        boolean locked,
        boolean hidden,
        @io.swagger.v3.oas.annotations.media.ArraySchema(minItems = 1, maxItems = 100)
                List<Row> rows) {
    public enum Kind {
        LINE,
        BAR,
        HISTOGRAM,
        HEATMAP,
        SCATTER,
        BOX,
        AREA,
        FLAME,
        SANKEY,
        NETWORK,
        TREEMAP,
        VIOLIN,
        RADAR,
        WATERFALL,
        TIMELINE,
        GANTT
    }

    public enum DataOrigin {
        MEASURED,
        ILLUSTRATIVE
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualDataChartRow")
    public record Row(
            @io.swagger.v3.oas.annotations.media.Schema(minLength = 1, maxLength = 60) String label,
            String series,
            String source,
            String target,
            String parent,
            @io.swagger.v3.oas.annotations.media.ArraySchema(
                            minItems = 1,
                            maxItems = 100,
                            schema =
                                    @io.swagger.v3.oas.annotations.media.Schema(
                                            minimum = "-1000000000",
                                            maximum = "1000000000"))
                    List<Double> values) {
        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void rejectUnknown(String name, Object value) {
            throw invalid();
        }

        public Row {
            required(label, 60);
            VisualText.validate(series, 60);
            VisualText.validate(source, 60);
            VisualText.validate(target, 60);
            VisualText.validate(parent, 60);
            if (values == null
                    || values.isEmpty()
                    || values.size() > 100
                    || values.stream()
                            .anyMatch(
                                    value ->
                                            value == null
                                                    || !Double.isFinite(value)
                                                    || Math.abs(value) > 1e9)) {
                throw invalid();
            }
            values = List.copyOf(values);
        }
    }

    @com.fasterxml.jackson.annotation.JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw invalid();
    }

    public VisualChart {
        required(id, 100);
        required(title, 80);
        VisualText.validate(xLabel, 40);
        VisualText.validate(yLabel, 40);
        VisualText.validate(unit, 40);
        VisualText.validate(conditions, 500);
        if (kind == null
                || dataOrigin == null
                || x < 0
                || y < 0
                || width < 600
                || height < 400
                || (long) x + width > 1080
                || (long) y + height > 1920
                || rows == null
                || rows.isEmpty()
                || rows.size() > 100
                || rows.stream().anyMatch(row -> row == null)) {
            throw invalid();
        }
        rows = List.copyOf(rows);
        if (rows.stream().mapToInt(row -> row.values().size()).sum() > 1000
                || new HashSet<>(rows.stream().map(Row::label).toList()).size() != rows.size()) {
            throw invalid();
        }
        int columns =
                switch (kind) {
                    case LINE, AREA, SCATTER, TIMELINE, GANTT -> 2;
                    case HEATMAP, FLAME -> 3;
                    case BOX, VIOLIN -> -1;
                    default -> 1;
                };
        if (rows.stream()
                .anyMatch(
                        row ->
                                columns == -1
                                        ? row.values().size() < 2
                                        : row.values().size() != columns)) {
            throw invalid();
        }
        if ((kind == Kind.BOX || kind == Kind.VIOLIN || kind == Kind.RADAR) && rows.size() > 16
                || kind == Kind.RADAR && rows.size() < 3) {
            throw invalid();
        }
        for (Row row : rows) {
            var v = row.values();
            if (!Set.of(Kind.SANKEY, Kind.NETWORK).contains(kind)
                            && ((row.source() != null && !row.source().isBlank())
                                    || (row.target() != null && !row.target().isBlank()))
                    || !Set.of(Kind.TREEMAP, Kind.FLAME).contains(kind)
                            && row.parent() != null
                            && !row.parent().isBlank()) {
                throw invalid();
            }
            if ((kind == Kind.TREEMAP && v.getFirst() <= 0)
                    || Set.of(Kind.RADAR, Kind.SANKEY, Kind.NETWORK).contains(kind)
                            && v.getFirst() < 0
                    || Set.of(Kind.FLAME, Kind.TIMELINE, Kind.GANTT).contains(kind)
                            && v.get(0) > v.get(1)) {
                throw invalid();
            }
            if (kind == Kind.HEATMAP
                    && (v.get(0) < 0
                            || v.get(0) > 19
                            || v.get(0) != Math.rint(v.get(0))
                            || v.get(1) < 0
                            || v.get(1) > 19
                            || v.get(1) != Math.rint(v.get(1)))) {
                throw invalid();
            }
            if (kind == Kind.FLAME
                    && (v.get(2) < 0 || v.get(2) > 19 || v.get(2) != Math.rint(v.get(2)))) {
                throw invalid();
            }
            if (kind == Kind.SANKEY || kind == Kind.NETWORK) {
                required(row.source(), 60);
                required(row.target(), 60);
                if (row.source().equals(row.target())) {
                    throw invalid();
                }
            }
        }
        if (kind == Kind.HEATMAP
                && new HashSet<>(
                                        rows.stream()
                                                .map(
                                                        row ->
                                                                List.of(
                                                                        row.values()
                                                                                .get(0)
                                                                                .intValue(),
                                                                        row.values()
                                                                                .get(1)
                                                                                .intValue()))
                                                .toList())
                                .size()
                        != rows.size()) {
            throw invalid();
        }
        if (kind == Kind.LINE || kind == Kind.AREA) {
            var prior = new java.util.HashMap<String, Double>();
            for (var row : rows) {
                String series = row.series() == null ? "" : row.series();
                Double last = prior.put(series, row.values().getFirst());
                if (last != null && row.values().getFirst() <= last) {
                    throw invalid();
                }
            }
        }
        if (kind == Kind.TREEMAP || kind == Kind.FLAME) {
            validateHierarchy(rows, kind);
        }
        if (kind == Kind.SANKEY) {
            validateFlow(rows);
        }
        if (kind == Kind.FLAME) {
            for (int a = 0; a < rows.size(); a++) {
                for (int b = a + 1; b < rows.size(); b++) {
                    var left = rows.get(a).values();
                    var right = rows.get(b).values();
                    if (left.get(2).intValue() == right.get(2).intValue()
                            && Math.max(left.get(0), right.get(0))
                                    < Math.min(left.get(1), right.get(1))) {
                        throw invalid();
                    }
                }
            }
        }
    }

    private static void validateHierarchy(List<Row> rows, Kind kind) {
        Map<String, Row> byName = rows.stream().collect(Collectors.toMap(Row::label, row -> row));
        for (Row row : rows) {
            Set<String> path = new HashSet<>();
            Row cursor = row;
            while (cursor.parent() != null && !cursor.parent().isBlank()) {
                if (!path.add(cursor.label())) {
                    throw invalid();
                }
                Row parent = byName.get(cursor.parent());
                if (parent == null) {
                    throw invalid();
                }
                if (kind == Kind.FLAME
                        && (cursor.values().get(0) < parent.values().get(0)
                                || cursor.values().get(1) > parent.values().get(1)
                                || cursor.values().get(2) != parent.values().get(2) + 1)) {
                    throw invalid();
                }
                cursor = parent;
            }
            if (kind == Kind.FLAME && cursor.values().get(2) != 0) {
                throw invalid();
            }
        }
    }

    private static void validateFlow(List<Row> rows) {
        var nodes = new HashSet<String>();
        rows.forEach(
                row -> {
                    nodes.add(row.source());
                    nodes.add(row.target());
                });
        var remaining = new HashSet<>(nodes);
        for (int pass = 0; pass <= nodes.size(); pass++) {
            var ready =
                    remaining.stream()
                            .filter(
                                    node ->
                                            rows.stream()
                                                    .noneMatch(
                                                            row ->
                                                                    row.target().equals(node)
                                                                            && remaining.contains(
                                                                                    row.source())))
                            .toList();
            if (ready.isEmpty()) {
                break;
            }
            remaining.removeAll(ready);
        }
        if (!remaining.isEmpty()) {
            throw invalid();
        }
    }

    private static void required(String value, int maximum) {
        if (value == null || value.isBlank()) {
            throw invalid();
        }
        VisualText.validate(value, maximum);
    }

    private static VisualExplanationException invalid() {
        return new VisualExplanationException(
                VisualExplanationErrorCode.INVALID_STRUCTURE,
                "Invalid data chart; check type, bounded table and references");
    }
}
