package com.imjanghyeog.knowledgeos.visual.application;

import java.util.List;
import com.imjanghyeog.knowledgeos.visual.domain.VisualChart;

/** Shared synthetic chart inputs for renderer and real database integration tests. */
public final class VisualChartFixtures {
    private VisualChartFixtures() {}

    public static VisualChart.Row row(String label, double... values) {
        return new VisualChart.Row(
                label, null, null, null, null, java.util.Arrays.stream(values).boxed().toList());
    }

    public static VisualChart chart(VisualChart.Kind kind, List<VisualChart.Row> rows) {
        return new VisualChart(
                "PRIVATE_CHART",
                kind,
                40,
                120,
                1000,
                640,
                "Data <chart>",
                "x",
                "y",
                "ms",
                "Selected conditions",
                VisualChart.DataOrigin.ILLUSTRATIVE,
                false,
                false,
                rows);
    }

    public static List<VisualChart.Row> rows(VisualChart.Kind kind) {
        return switch (kind) {
            case LINE, AREA, SCATTER -> List.of(row("a", 0, -2), row("b", 1, 3), row("c", 2, 1));
            case HISTOGRAM -> List.of(row("a", 0), row("b", 0), row("c", 2));
            case HEATMAP -> List.of(row("a", 0, 0, -2), row("b", 1, 0, 3));
            case BOX, VIOLIN -> List.of(row("a", 0, 1, 2, 3, 100), row("b", -3, -2, -1, 0));
            case SANKEY, NETWORK ->
                    List.of(
                            new VisualChart.Row("a", null, "Client", "Server", null, List.of(3.0)),
                            new VisualChart.Row("b", null, "Server", "DB", null, List.of(2.0)));
            case TREEMAP ->
                    List.of(
                            row("root", 100),
                            new VisualChart.Row("a", null, null, null, "root", List.of(1.0)),
                            new VisualChart.Row("b", null, null, null, "root", List.of(3.0)));
            case FLAME ->
                    List.of(
                            new VisualChart.Row(
                                    "child", null, null, null, "root", List.of(1.0, 2.0, 1.0)),
                            row("root", 0, 3, 0));
            case TIMELINE, GANTT -> List.of(row("a", -2, 1), row("b", 0, 3));
            case RADAR -> List.of(row("a", 1), row("b", 2), row("c", 3));
            default -> List.of(row("a", -3), row("b", 5), row("c", -4));
        };
    }
}
