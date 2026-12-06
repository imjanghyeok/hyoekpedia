package com.imjanghyeog.knowledgeos.visual.application;

import static org.assertj.core.api.Assertions.assertThat;
import static com.imjanghyeog.knowledgeos.visual.application.VisualChartFixtures.chart;
import static com.imjanghyeog.knowledgeos.visual.application.VisualChartFixtures.row;
import static com.imjanghyeog.knowledgeos.visual.application.VisualChartFixtures.rows;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.visual.domain.VisualChart;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

class VisualChartRendererTests {
    @ParameterizedTest
    @EnumSource(VisualChart.Kind.class)
    void everyKindHasDeterministicFiniteGeometryAndApprovedValues(VisualChart.Kind kind) {
        var input = chart(kind, rows(kind));
        var result = VisualChartRenderer.render(input);
        assertThat(VisualChartRenderer.render(input)).isEqualTo(result);
        assertThat(result.svg())
                .contains("<svg", "Data &lt;chart&gt;")
                .doesNotContain("PRIVATE_CHART", "NaN", "Infinity", "<chart>");
        assertThat(result.plot().rows()).hasSize(input.rows().size());
        assertThat(result.plot().marks()).isNotEmpty();
        for (var mark : result.plot().marks()) {
            assertThat(mark.x()).isBetween(40.0, 1040.0);
            assertThat(mark.y()).isBetween(120.0, 760.0);
            assertThat(mark.x() + mark.width()).isLessThanOrEqualTo(1040.01);
            assertThat(mark.y() + mark.height()).isLessThanOrEqualTo(760.01);
            assertThat(mark.rowIndexes())
                    .allMatch(index -> index >= 0 && index < input.rows().size());
        }
        var scene =
                new com.imjanghyeog.knowledgeos.visual.domain.VisualScene(
                        "scene",
                        1080,
                        1920,
                        4000,
                        List.of(),
                        List.of(),
                        List.of(),
                        List.of(),
                        List.of(),
                        List.of(input));
        String full = new SafeVisualSvgRenderer().render(scene);
        assertThat(full).contains(result.svg()).doesNotContain(input.id());
        assertThat(SafeVisualLayout.contentHeight(scene)).isEqualTo(780);
    }

    @Test
    void computedStatisticsAndAreaFollowActualValues() {
        assertThat(VisualChartRenderer.quantile(List.of(0.0, 1.0, 2.0, 3.0), 0.75)).isEqualTo(2.25);
        var box =
                VisualChartRenderer.render(chart(VisualChart.Kind.BOX, rows(VisualChart.Kind.BOX)));
        assertThat(box.plot().marks().getFirst().description())
                .contains("q1=1.00000", "중앙값=2.00000", "q3=3.00000", "수염 범위=0.00000..3.00000");
        var waterfall =
                VisualChartRenderer.render(
                        chart(VisualChart.Kind.WATERFALL, rows(VisualChart.Kind.WATERFALL)));
        assertThat(waterfall.plot().calculation()).contains("최종값=-2.00000");
        var histogram =
                VisualChartRenderer.render(
                        chart(
                                VisualChart.Kind.HISTOGRAM,
                                List.of(row("a", 2), row("b", 2), row("c", 2))));
        assertThat(histogram.plot().marks()).hasSize(1);
        assertThat(histogram.plot().marks().getFirst().rowIndexes()).containsExactly(0, 1, 2);
        assertThat(histogram.plot().marks().getFirst().description()).contains("개수=3");
        var tree =
                VisualChartRenderer.render(
                        chart(VisualChart.Kind.TREEMAP, rows(VisualChart.Kind.TREEMAP)));
        var a = tree.plot().marks().get(0);
        var b = tree.plot().marks().get(1);
        assertThat(b.width() * b.height() / (a.width() * a.height()))
                .isCloseTo(3, org.assertj.core.data.Offset.offset(0.00001));
        var flame =
                VisualChartRenderer.render(
                        chart(VisualChart.Kind.FLAME, rows(VisualChart.Kind.FLAME)));
        assertThat(flame.plot().marks().get(0).y()).isGreaterThan(flame.plot().marks().get(1).y());
    }

    @Test
    void violinResolvesNarrowGroupsAgainstWideSharedDomain() {
        var result =
                VisualChartRenderer.render(
                        chart(
                                VisualChart.Kind.VIOLIN,
                                List.of(row("narrow", 0, 0, 0), row("wide", -1000, 0, 1000))));
        assertThat(result.svg()).doesNotContain("NaN", "Infinity");
        assertThat(result.plot().calculation()).contains("41", "0.0100000");
        // Local support samples prevent an isolated peak from becoming a triangle
        // stretched across the otherwise much wider shared-axis sampling grid.
        var polygon =
                java.util.regex.Pattern.compile("<polygon points=\"([^\"]+)\"")
                        .matcher(result.svg());
        assertThat(polygon.find()).isTrue();
        boolean resolvedShoulder =
                java.util.Arrays.stream(polygon.group(1).trim().split(" +"))
                        .map(point -> point.split(","))
                        .anyMatch(
                                point ->
                                        Math.abs(Double.parseDouble(point[0]) - 308) > 10
                                                && Math.abs(Double.parseDouble(point[1]) - 336)
                                                        > 0.001
                                                && Math.abs(Double.parseDouble(point[1]) - 336)
                                                        < 0.1);
        assertThat(resolvedShoulder)
                .as("narrow density has shoulders near its peak, not across the wide global grid")
                .isTrue();
        assertThat(
                        VisualChartRenderer.render(
                                chart(
                                        VisualChart.Kind.VIOLIN,
                                        List.of(
                                                row("narrow", 0, 0, 0),
                                                row("wide", -1000, 0, 1000)))))
                .isEqualTo(result);
    }

    @Test
    void hiddenChartsNeverEnterStaticOrCropAndOldScenesDefaultEmpty() {
        var value = chart(VisualChart.Kind.BAR, rows(VisualChart.Kind.BAR));
        var hidden =
                new VisualChart(
                        value.id(),
                        value.kind(),
                        value.x(),
                        value.y(),
                        value.width(),
                        value.height(),
                        "SECRET",
                        null,
                        null,
                        null,
                        "SECRET_CONDITIONS",
                        value.dataOrigin(),
                        false,
                        true,
                        value.rows());
        var scene =
                new com.imjanghyeog.knowledgeos.visual.domain.VisualScene(
                        "scene",
                        1080,
                        1920,
                        4000,
                        List.of(),
                        List.of(),
                        List.of(),
                        List.of(),
                        List.of(),
                        List.of(hidden));
        assertThat(new SafeVisualSvgRenderer().render(scene)).doesNotContain("SECRET");
        assertThat(SafeVisualLayout.contentHeight(scene)).isEqualTo(1920);
        assertThat(
                        new com.imjanghyeog.knowledgeos.visual.domain.VisualScene(
                                        "old", 1080, 1920, 1, List.of(), List.of(), List.of())
                                .charts())
                .isEmpty();
    }

    @Test
    void rejectsInvalidNumericTablesAndGraphReferences() {
        assertThatThrownBy(() -> row("a", Double.NaN))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> row("a", Double.POSITIVE_INFINITY))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> row("a", 1e10)).isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () -> chart(VisualChart.Kind.LINE, List.of(row("a", 0, 1), row("b", 0, 2))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> chart(VisualChart.Kind.BAR, List.of(row("a", 1), row("a", 2))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                chart(
                                        VisualChart.Kind.HEATMAP,
                                        List.of(row("a", 1, 2, 3), row("b", 1, 2, 4))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                chart(
                                        VisualChart.Kind.TREEMAP,
                                        List.of(
                                                new VisualChart.Row(
                                                        "a",
                                                        null,
                                                        null,
                                                        null,
                                                        "missing",
                                                        List.of(1.0)))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                chart(
                                        VisualChart.Kind.SANKEY,
                                        List.of(
                                                new VisualChart.Row(
                                                        "a", null, "A", "B", null, List.of(1.0)),
                                                new VisualChart.Row(
                                                        "b", null, "B", "A", null, List.of(1.0)))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                chart(
                                        VisualChart.Kind.HEATMAP,
                                        List.of(row("a", 0, 0, 1), row("b", -0.0, 0, 2))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                chart(
                                        VisualChart.Kind.FLAME,
                                        List.of(row("a", 0, 2, 0), row("b", 1, 3, -0.0))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> chart(VisualChart.Kind.GANTT, List.of(row("a", 2, 1))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                chart(
                                        VisualChart.Kind.FLAME,
                                        List.of(row("a", 0, 2, 0), row("b", 1, 3, 0))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                chart(
                                        VisualChart.Kind.BAR,
                                        List.of(
                                                new VisualChart.Row(
                                                        "a",
                                                        null,
                                                        "UNUSED_SECRET",
                                                        null,
                                                        null,
                                                        List.of(1.0)))))
                .isInstanceOf(VisualExplanationException.class);
        var one = chart(VisualChart.Kind.BAR, List.of(row("a", 1)));
        var scene =
                new com.imjanghyeog.knowledgeos.visual.domain.VisualScene(
                        "scene",
                        1080,
                        1920,
                        1,
                        List.of(),
                        List.of(),
                        List.of(),
                        List.of(),
                        List.of(),
                        List.of(one, one));
        assertThatThrownBy(
                        () ->
                                new com.imjanghyeog.knowledgeos.visual.domain
                                        .VisualExplanationProject(
                                        1, UUID.randomUUID(), List.of(scene)))
                .isInstanceOf(VisualExplanationException.class);
    }
}
