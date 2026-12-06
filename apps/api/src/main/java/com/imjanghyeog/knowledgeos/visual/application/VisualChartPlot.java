package com.imjanghyeog.knowledgeos.visual.application;

import java.util.List;

/** Reviewed chart meaning and application-owned selection bounds, without authoring identity. */
@io.swagger.v3.oas.annotations.media.Schema(name = "VisualReviewedChartPlot")
public record VisualChartPlot(
        String kind,
        int x,
        int y,
        int width,
        int height,
        String title,
        String xLabel,
        String yLabel,
        String unit,
        String conditions,
        String dataOrigin,
        String calculation,
        List<DataRow> rows,
        List<Mark> marks) {
    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualReviewedChartRow")
    public record DataRow(
            String label,
            String series,
            String source,
            String target,
            String parent,
            List<Double> values) {
        public DataRow {
            values = List.copyOf(values);
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualChartSelectionMark")
    public record Mark(
            double x,
            double y,
            double width,
            double height,
            List<Integer> rowIndexes,
            String description) {
        public Mark {
            rowIndexes = List.copyOf(rowIndexes);
        }
    }

    public VisualChartPlot {
        rows = List.copyOf(rows);
        marks = List.copyOf(marks);
    }
}
