package com.imjanghyeog.knowledgeos.visual.application;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.imjanghyeog.knowledgeos.visual.domain.VisualChart;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElement;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElementType;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;

/** One deterministic engine for private preview, saved SVG/PNG and approved plots. */
public final class VisualChartRenderer {
    public static final String VERSION = "data-chart-v1";
    private static final String[] COLORS = {
        "#8bd3ff", "#f1c875", "#ba9ffb", "#81d8b7", "#ee9eab", "#88adf0"
    };

    private VisualChartRenderer() {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualChartPreviewResult")
    public record Result(String svg, VisualChartPlot plot) {}

    public static Result render(VisualChart chart) {
        var canvas = new Canvas(chart);
        switch (chart.kind()) {
            case LINE, AREA, SCATTER -> cartesian(canvas);
            case BAR, WATERFALL -> bars(canvas);
            case HISTOGRAM -> histogram(canvas);
            case HEATMAP -> heatmap(canvas);
            case BOX, VIOLIN -> distribution(canvas);
            case RADAR -> radar(canvas);
            case TIMELINE, GANTT, FLAME -> intervals(canvas);
            case NETWORK -> network(canvas);
            case SANKEY -> sankey(canvas);
            case TREEMAP -> treemap(canvas);
        }
        return canvas.finish();
    }

    public static double quantile(List<Double> sample, double probability) {
        var sorted = sample.stream().sorted().toList();
        double index = (sorted.size() - 1) * probability;
        int low = (int) Math.floor(index), high = (int) Math.ceil(index);
        return sorted.get(low) + (sorted.get(high) - sorted.get(low)) * (index - low);
    }

    private record Scale(double low, double high, double start, double end) {
        double at(double value) {
            return start + (value - low) / (high - low) * (end - start);
        }
    }

    private static Scale scale(double low, double high, double start, double end) {
        if (low == high) {
            double padding = Math.max(1, Math.abs(low) * 0.05);
            low -= padding;
            high += padding;
        }
        return new Scale(low, high, start, end);
    }

    private static Scale valueScale(Canvas c, List<Double> values, boolean zero) {
        double low = values.stream().mapToDouble(Double::doubleValue).min().orElse(0);
        double high = values.stream().mapToDouble(Double::doubleValue).max().orElse(1);
        return scale(
                zero ? Math.min(0, low) : low, zero ? Math.max(0, high) : high, c.bottom, c.top);
    }

    private static void cartesian(Canvas c) {
        var xs = c.chart.rows().stream().map(row -> row.values().get(0)).toList();
        var ys = c.chart.rows().stream().map(row -> row.values().get(1)).toList();
        var x =
                scale(
                        xs.stream().mapToDouble(Double::doubleValue).min().orElseThrow(),
                        xs.stream().mapToDouble(Double::doubleValue).max().orElseThrow(),
                        c.left,
                        c.right);
        var y = valueScale(c, ys, c.chart.kind() == VisualChart.Kind.AREA);
        c.axes(x, y);
        Map<String, Integer> prior = new LinkedHashMap<>();
        Map<String, Integer> colors = new LinkedHashMap<>();
        for (int i = 0; i < xs.size(); i++) {
            String series = c.chart.rows().get(i).series();
            int color =
                    colors.computeIfAbsent(series == null ? "" : series, ignored -> colors.size());
            double px = x.at(xs.get(i)), py = y.at(ys.get(i));
            Integer last = prior.put(series, i);
            if (last != null && c.chart.kind() != VisualChart.Kind.SCATTER) {
                double lx = x.at(xs.get(last)), ly = y.at(ys.get(last));
                if (c.chart.kind() == VisualChart.Kind.AREA) {
                    c.polygon(
                            List.of(
                                    new Point(lx, y.at(0)),
                                    new Point(lx, ly),
                                    new Point(px, py),
                                    new Point(px, y.at(0))),
                            color,
                            0.2);
                }
                c.line(lx, ly, px, py, color, 3);
                c.mark(
                        Math.min(lx, px),
                        Math.min(ly, py),
                        Math.max(8, Math.abs(px - lx)),
                        Math.max(8, Math.abs(py - ly)),
                        List.of(last, i),
                        "연속 값 구간");
            }
            c.circle(px, py, 5, color);
            c.mark(
                    px - 8,
                    py - 8,
                    16,
                    16,
                    List.of(i),
                    c.chart.rows().get(i).label()
                            + ": "
                            + number(xs.get(i))
                            + ", "
                            + number(ys.get(i)));
        }
    }

    private static void bars(Canvas c) {
        var values = c.chart.rows().stream().map(row -> row.values().getFirst()).toList();
        boolean waterfall = c.chart.kind() == VisualChart.Kind.WATERFALL;
        List<Double> endpoints = new ArrayList<>();
        endpoints.add(0.0);
        double total = 0;
        for (double value : values) {
            total = waterfall ? total + value : value;
            endpoints.add(total);
        }
        var y = valueScale(c, endpoints, true);
        c.categories(values.size(), y);
        double band = (c.right - c.left) / values.size(), previous = 0;
        for (int i = 0; i < values.size(); i++) {
            double from = waterfall ? previous : 0, to = from + values.get(i);
            double left = c.left + band * i + band * 0.12,
                    top = Math.min(y.at(from), y.at(to)),
                    height = Math.max(2, Math.abs(y.at(from) - y.at(to)));
            c.rect(left, top, band * 0.76, height, values.get(i) >= 0 ? 0 : 4, 0.85);
            if (waterfall && i > 0) {
                c.line(c.left + band * (i - 0.12), y.at(from), left, y.at(from), 2, 2);
            }
            c.mark(
                    left,
                    top,
                    band * 0.76,
                    height,
                    List.of(i),
                    c.chart.rows().get(i).label()
                            + ": "
                            + number(values.get(i))
                            + (waterfall ? " / total " + number(to) : ""));
            previous = to;
        }
        c.calculation =
                waterfall
                        ? VERSION + ": 표 순서대로 증감값을 누적합니다. 최종값=" + number(previous)
                        : VERSION + ": 0을 기준으로 양수와 음수를 표시합니다.";
    }

    private static void histogram(Canvas c) {
        var values = c.chart.rows().stream().map(row -> row.values().getFirst()).toList();
        double low = values.stream().mapToDouble(Double::doubleValue).min().orElseThrow(),
                high = values.stream().mapToDouble(Double::doubleValue).max().orElseThrow();
        boolean constant = low == high;
        int bins = constant ? 1 : Math.min(12, (int) Math.ceil(Math.sqrt(values.size())));
        if (constant) {
            low -= 0.5;
            high += 0.5;
        }
        double binWidth = (high - low) / bins;
        List<List<Integer>> members = new ArrayList<>();
        for (int b = 0; b < bins; b++) {
            members.add(new ArrayList<>());
        }
        for (int i = 0; i < values.size(); i++) {
            members.get(Math.min(bins - 1, (int) ((values.get(i) - low) / binWidth))).add(i);
        }
        var x = scale(low, high, c.left, c.right);
        var y =
                scale(
                        0,
                        Math.max(1, members.stream().mapToInt(List::size).max().orElseThrow()),
                        c.bottom,
                        c.top);
        c.axes(x, y);
        for (int b = 0; b < bins; b++) {
            double start = x.at(low + b * binWidth), end = x.at(low + (b + 1) * binWidth);
            double top = y.at(members.get(b).size());
            c.rect(start + 1, top, end - start - 2, Math.max(1, c.bottom - top), 0, 0.85);
            c.mark(
                    start,
                    top,
                    end - start,
                    Math.max(1, c.bottom - top),
                    members.get(b),
                    "["
                            + number(low + b * binWidth)
                            + ", "
                            + number(low + (b + 1) * binWidth)
                            + (b == bins - 1 ? "]" : ")")
                            + ": 개수="
                            + members.get(b).size());
        }
        c.calculation =
                VERSION
                        + ": 같은 폭의 구간을 min(12, ceil(√표본 수))개로 나눕니다. 마지막 구간은 상한을 포함합니다. 표본 수="
                        + values.size()
                        + "; 구간 수="
                        + bins
                        + "; 세로축=개수";
    }

    private static void heatmap(Canvas c) {
        int columns =
                1
                        + c.chart.rows().stream()
                                .mapToInt(row -> row.values().get(0).intValue())
                                .max()
                                .orElseThrow();
        int rows =
                1
                        + c.chart.rows().stream()
                                .mapToInt(row -> row.values().get(1).intValue())
                                .max()
                                .orElseThrow();
        var values = c.chart.rows().stream().map(row -> row.values().get(2)).toList();
        double low = values.stream().mapToDouble(Double::doubleValue).min().orElseThrow(),
                high = values.stream().mapToDouble(Double::doubleValue).max().orElseThrow();
        c.axes(scale(0, columns, c.left, c.right), scale(0, rows, c.top, c.bottom));
        double width = (c.right - c.left) / columns, height = (c.bottom - c.top) / rows;
        for (int i = 0; i < c.chart.rows().size(); i++) {
            var v = c.chart.rows().get(i).values();
            double x = c.left + v.get(0) * width, y = c.top + v.get(1) * height;
            c.rect(
                    x + 1,
                    y + 1,
                    width - 2,
                    height - 2,
                    v.get(2) < 0 ? 4 : 0,
                    low == high ? 0.8 : 0.15 + 0.85 * (v.get(2) - low) / (high - low));
            c.mark(
                    x,
                    y,
                    width,
                    height,
                    List.of(i),
                    c.chart.rows().get(i).label() + ": " + number(v.get(2)));
        }
        c.calculation = VERSION + ": 관측된 최솟값·최댓값으로 셀의 불투명도를 계산합니다. 없는 셀은 비워 둡니다.";
    }

    private static void distribution(Canvas c) {
        var values = c.chart.rows().stream().flatMap(row -> row.values().stream()).toList();
        var y = valueScale(c, values, false);
        double band = (c.right - c.left) / c.chart.rows().size();
        c.categories(c.chart.rows().size(), y);
        var summaries = new ArrayList<String>();
        for (int i = 0; i < c.chart.rows().size(); i++) {
            var row = c.chart.rows().get(i);
            var sample = row.values();
            double q1 = quantile(sample, 0.25),
                    median = quantile(sample, 0.5),
                    q3 = quantile(sample, 0.75),
                    iqr = q3 - q1;
            double low =
                    sample.stream()
                            .mapToDouble(Double::doubleValue)
                            .filter(v -> v >= q1 - 1.5 * iqr)
                            .min()
                            .orElse(q1);
            double high =
                    sample.stream()
                            .mapToDouble(Double::doubleValue)
                            .filter(v -> v <= q3 + 1.5 * iqr)
                            .max()
                            .orElse(q3);
            double center = c.left + (i + 0.5) * band;
            if (c.chart.kind() == VisualChart.Kind.BOX) {
                c.line(center, y.at(low), center, y.at(high), i, 2);
                c.rect(
                        center - band * 0.25,
                        y.at(q3),
                        band * 0.5,
                        Math.max(2, y.at(q1) - y.at(q3)),
                        i,
                        0.45);
                c.line(
                        center - band * 0.25,
                        y.at(median),
                        center + band * 0.25,
                        y.at(median),
                        i,
                        4);
                c.line(center - band * 0.15, y.at(low), center + band * 0.15, y.at(low), i, 2);
                c.line(center - band * 0.15, y.at(high), center + band * 0.15, y.at(high), i, 2);
                for (double v : sample) {
                    if (v < low || v > high) {
                        c.circle(center, y.at(v), 4, i);
                    }
                }
            } else {
                double mean =
                        sample.stream().mapToDouble(Double::doubleValue).average().orElseThrow();
                double sd =
                        Math.sqrt(
                                sample.stream().mapToDouble(v -> (v - mean) * (v - mean)).sum()
                                        / (sample.size() - 1));
                double bandwidth = 1.06 * sd * Math.pow(sample.size(), -0.2);
                if (bandwidth == 0) {
                    bandwidth = Math.max(1e-6, Math.max(1, Math.abs(mean)) * 0.01);
                }
                var gridSet = new java.util.TreeSet<Double>(sample);
                double localLow =
                        Math.max(
                                y.low,
                                sample.stream().mapToDouble(Double::doubleValue).min().orElseThrow()
                                        - 4 * bandwidth);
                double localHigh =
                        Math.min(
                                y.high,
                                sample.stream().mapToDouble(Double::doubleValue).max().orElseThrow()
                                        + 4 * bandwidth);
                for (int p = 0; p <= 40; p++) {
                    gridSet.add(y.low + (y.high - y.low) * p / 40);
                    gridSet.add(localLow + (localHigh - localLow) * p / 40);
                }
                var grid = List.copyOf(gridSet);
                double[] density = new double[grid.size()];
                double max = 0;
                for (int p = 0; p < density.length; p++) {
                    double value = grid.get(p);
                    double sum = 0;
                    for (double v : sample) {
                        double z = (value - v) / bandwidth;
                        sum += Math.exp(-0.5 * z * z);
                    }
                    density[p] = sum / (sample.size() * bandwidth * Math.sqrt(2 * Math.PI));
                    max = Math.max(max, density[p]);
                }
                var points = new ArrayList<Point>();
                for (int p = 0; p < density.length; p++) {
                    points.add(
                            new Point(
                                    center - (max == 0 ? 0 : density[p] / max * band * 0.35),
                                    y.at(grid.get(p))));
                }
                for (int p = density.length - 1; p >= 0; p--) {
                    points.add(
                            new Point(
                                    center + (max == 0 ? 0 : density[p] / max * band * 0.35),
                                    y.at(grid.get(p))));
                }
                c.polygon(points, i, 0.5);
                c.circle(center, y.at(median), 4, i);
                summaries.add(row.label() + ": 대역폭=" + number(bandwidth));
            }
            String detail =
                    row.label()
                            + ": n="
                            + sample.size()
                            + "; q1="
                            + number(q1)
                            + "; 중앙값="
                            + number(median)
                            + "; q3="
                            + number(q3)
                            + "; 수염 범위="
                            + number(low)
                            + ".."
                            + number(high);
            summaries.add(detail);
            c.mark(center - band * 0.35, c.top, band * 0.7, c.bottom - c.top, List.of(i), detail);
        }
        c.calculation =
                VERSION
                        + ": 타입 7 분위수. "
                        + (c.chart.kind() == VisualChart.Kind.BOX
                                ? "1.5 IQR 경계 안의 관측값까지 수염을 그리고 이상치를 별도 점으로 표시합니다. "
                                : "Gaussian KDE: 대역폭=1.06×표본 표준편차×n^(-0.2). 공통 관측 범위의 41점, 각 그룹의 ±4 대역폭 범위 41점과 표본 위치에서 계산합니다. 동일 표본은 max(1e-6,max(1,|평균|)×0.01)의 대역폭을 사용합니다. 폭은 그룹별로 정규화합니다. ")
                        + String.join(" / ", summaries);
    }

    private static void radar(Canvas c) {
        int count = c.chart.rows().size();
        double max =
                Math.max(
                        1,
                        c.chart.rows().stream()
                                .mapToDouble(row -> row.values().getFirst())
                                .max()
                                .orElseThrow());
        double cx = (c.left + c.right) / 2,
                cy = (c.top + c.bottom) / 2,
                radius = Math.min(c.right - c.left, c.bottom - c.top) * 0.43;
        var polygon = new ArrayList<Point>();
        for (int i = 0; i < count; i++) {
            double angle = -Math.PI / 2 + i * 2 * Math.PI / count;
            double ex = cx + radius * Math.cos(angle), ey = cy + radius * Math.sin(angle);
            c.line(cx, cy, ex, ey, 2, 1);
            for (int tick = 1; tick <= 4; tick++) {
                double other = -Math.PI / 2 + ((i + 1) % count) * 2 * Math.PI / count;
                c.line(
                        cx + radius * tick / 4 * Math.cos(angle),
                        cy + radius * tick / 4 * Math.sin(angle),
                        cx + radius * tick / 4 * Math.cos(other),
                        cy + radius * tick / 4 * Math.sin(other),
                        2,
                        1);
            }
            double fraction = c.chart.rows().get(i).values().getFirst() / max;
            double px = cx + radius * fraction * Math.cos(angle),
                    py = cy + radius * fraction * Math.sin(angle);
            polygon.add(new Point(px, py));
            c.circle(px, py, 4, 0);
            c.text(Integer.toString(i + 1), ex - 16, ey - 16, 32, 32, true, 16, 20);
            c.mark(
                    px - 8,
                    py - 8,
                    16,
                    16,
                    List.of(i),
                    c.chart.rows().get(i).label()
                            + ": "
                            + number(c.chart.rows().get(i).values().getFirst()));
        }
        c.polygon(polygon, 0, 0.25);
        c.calculation = VERSION + ": 모든 축의 공통 범위=0.." + number(max) + ". 축 번호는 표 순서입니다.";
    }

    private static void intervals(Canvas c) {
        boolean flame = c.chart.kind() == VisualChart.Kind.FLAME;
        Map<String, Integer> lanes = new LinkedHashMap<>();
        List<Integer> rowLanes = new ArrayList<>();
        for (var row : c.chart.rows()) {
            String lane =
                    flame
                            ? row.values().get(2).toString()
                            : row.series() == null || row.series().isBlank()
                                    ? row.label()
                                    : row.series();
            rowLanes.add(
                    flame
                            ? row.values().get(2).intValue()
                            : lanes.computeIfAbsent(lane, ignored -> lanes.size()));
        }
        int laneCount =
                flame
                        ? 1 + rowLanes.stream().mapToInt(Integer::intValue).max().orElseThrow()
                        : lanes.size();
        double
                low =
                        c.chart.rows().stream()
                                .mapToDouble(row -> row.values().get(0))
                                .min()
                                .orElseThrow(),
                high =
                        c.chart.rows().stream()
                                .mapToDouble(row -> row.values().get(1))
                                .max()
                                .orElseThrow();
        var x = scale(low, high, c.left, c.right);
        c.axes(x, scale(0, laneCount, c.top, c.bottom));
        double height = (c.bottom - c.top) / laneCount;
        for (int i = 0; i < c.chart.rows().size(); i++) {
            var row = c.chart.rows().get(i);
            double start = x.at(row.values().get(0)),
                    end = x.at(row.values().get(1)),
                    top = c.top + rowLanes.get(i) * height;
            double barHeight =
                    c.chart.kind() == VisualChart.Kind.TIMELINE
                            ? Math.min(12, height * 0.5)
                            : height * 0.7;
            c.rect(
                    start,
                    top + height * 0.15,
                    Math.max(2, end - start),
                    barHeight,
                    rowLanes.get(i),
                    0.85);
            if (c.chart.kind() == VisualChart.Kind.TIMELINE) {
                c.circle(start, top + height * 0.15 + barHeight / 2, 4, rowLanes.get(i));
                c.circle(end, top + height * 0.15 + barHeight / 2, 4, rowLanes.get(i));
            }
            c.mark(
                    start,
                    top + height * 0.15,
                    Math.max(2, end - start),
                    barHeight,
                    List.of(i),
                    row.label()
                            + ": "
                            + number(row.values().get(0))
                            + ".."
                            + number(row.values().get(1)));
            if (flame && end - start > 50 && barHeight > 32) {
                c.badge(
                        Integer.toString(i + 1),
                        (start + end) / 2,
                        top + height * 0.15 + barHeight / 2);
            }
        }
        c.calculation =
                VERSION
                        + ": 숫자로 표시한 시간 구간. "
                        + (flame
                                ? "부모 구간·깊이를 검증하며 너비=끝−시작입니다."
                                : "표의 시리즈별로 구간을 나누며 날짜·시간대는 추론하지 않습니다.");
    }

    private static List<String> graphNodes(Canvas c) {
        var nodes = new java.util.LinkedHashSet<String>();
        c.chart
                .rows()
                .forEach(
                        row -> {
                            nodes.add(row.source());
                            nodes.add(row.target());
                        });
        if (nodes.size() > 30) {
            throw invalid();
        }
        return List.copyOf(nodes);
    }

    private static void network(Canvas c) {
        var nodes = graphNodes(c);
        var positions = new LinkedHashMap<String, Point>();
        double cx = (c.left + c.right) / 2, cy = (c.top + c.bottom) / 2;
        for (int i = 0; i < nodes.size(); i++) {
            double angle = i * 2 * Math.PI / nodes.size();
            positions.put(
                    nodes.get(i),
                    new Point(
                            cx + (c.right - c.left) * 0.36 * Math.cos(angle),
                            cy + (c.bottom - c.top) * 0.36 * Math.sin(angle)));
        }
        double max =
                Math.max(
                        1,
                        c.chart.rows().stream()
                                .mapToDouble(row -> row.values().getFirst())
                                .max()
                                .orElseThrow());
        for (int i = 0; i < c.chart.rows().size(); i++) {
            var row = c.chart.rows().get(i);
            var from = positions.get(row.source());
            var to = positions.get(row.target());
            double dx = to.x - from.x,
                    dy = to.y - from.y,
                    length = Math.hypot(dx, dy),
                    ux = dx / length,
                    uy = dy / length;
            double tipX = to.x - ux * 16, tipY = to.y - uy * 16;
            c.line(
                    from.x + ux * 14,
                    from.y + uy * 14,
                    tipX,
                    tipY,
                    i,
                    1 + row.values().getFirst() / max * 6);
            c.polygon(
                    List.of(
                            new Point(tipX, tipY),
                            new Point(tipX - ux * 12 - uy * 6, tipY - uy * 12 + ux * 6),
                            new Point(tipX - ux * 12 + uy * 6, tipY - uy * 12 - ux * 6)),
                    i,
                    0.9);
            c.mark(
                    Math.min(from.x, to.x),
                    Math.min(from.y, to.y),
                    Math.max(8, Math.abs(from.x - to.x)),
                    Math.max(8, Math.abs(from.y - to.y)),
                    List.of(i),
                    row.source() + " -> " + row.target() + ": " + number(row.values().getFirst()));
        }
        for (int i = 0; i < nodes.size(); i++) {
            var point = positions.get(nodes.get(i));
            c.circle(point.x, point.y, 12, i);
            c.text(Integer.toString(i + 1), point.x - 20, point.y - 40, 40, 28, true, 16, 20);
        }
        c.calculation =
                VERSION
                        + ": 노드를 원형으로 배치하며 화살표 너비는 1 + 6×(가중치/최대 가중치)이며 최소 최대값은 1입니다. 노드 번호의 이름 순서="
                        + String.join(", ", nodes);
    }

    private static void sankey(Canvas c) {
        var nodes = graphNodes(c);
        Map<String, Integer> depths = new LinkedHashMap<>();
        for (String node : nodes) {
            depths.put(node, 0);
        }
        for (int pass = 0; pass < nodes.size(); pass++) {
            for (var row : c.chart.rows()) {
                depths.put(
                        row.target(),
                        Math.max(depths.get(row.target()), depths.get(row.source()) + 1));
            }
        }
        int maxDepth = depths.values().stream().mapToInt(Integer::intValue).max().orElseThrow();
        Map<String, Double> incoming = new LinkedHashMap<>(), outgoing = new LinkedHashMap<>();
        nodes.forEach(
                node -> {
                    incoming.put(node, 0.0);
                    outgoing.put(node, 0.0);
                });
        c.chart
                .rows()
                .forEach(
                        row -> {
                            incoming.merge(row.target(), row.values().getFirst(), Double::sum);
                            outgoing.merge(row.source(), row.values().getFirst(), Double::sum);
                        });
        double maxLayerWeight = 0;
        int maxLayerCount = 1;
        for (int depth = 0; depth <= maxDepth; depth++) {
            final int d = depth;
            var layer = nodes.stream().filter(node -> depths.get(node) == d).toList();
            maxLayerCount = Math.max(maxLayerCount, layer.size());
            maxLayerWeight =
                    Math.max(
                            maxLayerWeight,
                            layer.stream()
                                    .mapToDouble(
                                            node ->
                                                    Math.max(
                                                            1e-6,
                                                            Math.max(
                                                                    incoming.get(node),
                                                                    outgoing.get(node))))
                                    .sum());
        }
        double unit =
                Math.max(1, c.bottom - c.top - (maxLayerCount - 1) * 12)
                        / Math.max(1e-6, maxLayerWeight);
        Map<String, Point> positions = new LinkedHashMap<>();
        for (int depth = 0; depth <= maxDepth; depth++) {
            double top = c.top;
            for (String node : nodes) {
                if (depths.get(node) != depth) {
                    continue;
                }
                positions.put(
                        node,
                        new Point(
                                c.left + (c.right - c.left - 20) * depth / Math.max(1, maxDepth),
                                top));
                top += Math.max(1e-6, Math.max(incoming.get(node), outgoing.get(node))) * unit + 12;
            }
        }
        Map<String, Double> fromUsed = new LinkedHashMap<>(), toUsed = new LinkedHashMap<>();
        nodes.forEach(
                node -> {
                    fromUsed.put(node, 0.0);
                    toUsed.put(node, 0.0);
                });
        for (int i = 0; i < c.chart.rows().size(); i++) {
            var row = c.chart.rows().get(i);
            var from = positions.get(row.source());
            var to = positions.get(row.target());
            double weight = row.values().getFirst();
            double sy = from.y + fromUsed.get(row.source()) * unit,
                    ty = to.y + toUsed.get(row.target()) * unit,
                    height = weight * unit;
            c.polygon(
                    List.of(
                            new Point(from.x + 20, sy),
                            new Point(to.x, ty),
                            new Point(to.x, ty + height),
                            new Point(from.x + 20, sy + height)),
                    i,
                    0.45);
            c.mark(
                    from.x + 20,
                    Math.min(sy, ty),
                    to.x - from.x - 20,
                    Math.max(2, Math.abs(ty - sy) + height),
                    List.of(i),
                    row.source() + " -> " + row.target() + ": " + number(weight));
            fromUsed.merge(row.source(), weight, Double::sum);
            toUsed.merge(row.target(), weight, Double::sum);
        }
        var summaries = new ArrayList<String>();
        for (int i = 0; i < nodes.size(); i++) {
            String node = nodes.get(i);
            var p = positions.get(node);
            double nodeHeight =
                    Math.max(2, Math.max(incoming.get(node), outgoing.get(node)) * unit);
            c.rect(p.x, p.y, 20, nodeHeight, i, 0.9);
            c.badge(
                    Integer.toString(i + 1),
                    depths.get(node) == maxDepth ? p.x - 24 : p.x + 44,
                    p.y + nodeHeight / 2);
            summaries.add(
                    (i + 1)
                            + "="
                            + node
                            + " 유입="
                            + number(incoming.get(node))
                            + " 유출="
                            + number(outgoing.get(node)));
        }
        c.calculation =
                VERSION
                        + ": DAG 단계별로 배치하며 흐름량·너비의 공통 척도를 사용합니다. 노드 높이는 유입과 유출 중 큰 값입니다. 서로 다른 흐름량이 보존된다고 가정하지 않습니다. "
                        + String.join(" / ", summaries);
    }

    private static void treemap(Canvas c) {
        var rows = c.chart.rows();
        var children = new LinkedHashMap<String, List<Integer>>();
        for (int i = 0; i < rows.size(); i++) {
            String parent = rows.get(i).parent();
            children.computeIfAbsent(
                            parent == null || parent.isBlank() ? "" : parent,
                            ignored -> new ArrayList<>())
                    .add(i);
        }
        drawTree(
                c,
                children,
                children.getOrDefault("", List.of()),
                c.left,
                c.top,
                c.right - c.left,
                c.bottom - c.top,
                0);
        c.calculation =
                VERSION + ": 계층을 번갈아 가로·세로로 나누며 면적은 하위 리프 가중치 합에 비례합니다. 부모 행의 입력 가중치는 사용하지 않습니다.";
    }

    private static double leafWeight(Canvas c, Map<String, List<Integer>> children, int index) {
        var row = c.chart.rows().get(index);
        var descendants = children.get(row.label());
        return descendants == null
                ? row.values().getFirst()
                : descendants.stream().mapToDouble(child -> leafWeight(c, children, child)).sum();
    }

    private static void drawTree(
            Canvas c,
            Map<String, List<Integer>> children,
            List<Integer> indexes,
            double x,
            double y,
            double width,
            double height,
            int depth) {
        double total = indexes.stream().mapToDouble(index -> leafWeight(c, children, index)).sum(),
                offset = 0;
        for (int index : indexes) {
            double weight = leafWeight(c, children, index), fraction = weight / total;
            double left = x + (depth % 2 == 0 ? offset * width : 0),
                    top = y + (depth % 2 != 0 ? offset * height : 0);
            double w = depth % 2 == 0 ? width * fraction : width,
                    h = depth % 2 != 0 ? height * fraction : height;
            var row = c.chart.rows().get(index);
            var descendants = children.get(row.label());
            if (descendants == null) {
                c.rect(left, top, w, h, index, 0.7);
                c.mark(left, top, w, h, List.of(index), row.label() + ": 리프 가중치=" + number(weight));
            } else {
                drawTree(c, children, descendants, left, top, w, h, depth + 1);
            }
            if (descendants == null && w > 50 && h > 32) {
                c.badge(Integer.toString(index + 1), left + w / 2, top + Math.min(24, h / 2));
            }
            offset += fraction;
        }
    }

    private record Point(double x, double y) {}

    private static String tickNumber(double value) {
        var format =
                new java.text.DecimalFormat(
                        Math.abs(value) >= 10000 || value != 0 && Math.abs(value) < 0.001
                                ? "0.##E0"
                                : "0.###",
                        java.text.DecimalFormatSymbols.getInstance(Locale.ROOT));
        return format.format(value);
    }

    private static String number(double value) {
        if (!Double.isFinite(value)) {
            throw invalid();
        }
        return String.format(Locale.ROOT, "%.6g", value);
    }

    private static VisualExplanationException invalid() {
        return new VisualExplanationException(
                VisualExplanationErrorCode.INVALID_STRUCTURE,
                "Chart geometry exceeds its safe readable bounds");
    }

    private static final class Canvas {
        final VisualChart chart;
        final StringBuilder svg = new StringBuilder();
        final List<VisualChartPlot.Mark> marks = new ArrayList<>();
        final double left = 88, top = 104, right, bottom;
        String calculation = VERSION;

        Canvas(VisualChart chart) {
            this.chart = chart;
            right = chart.width() - 32;
            bottom = chart.height() - 72;
            svg.append("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"")
                    .append(chart.width())
                    .append("\" height=\"")
                    .append(chart.height())
                    .append("\" viewBox=\"0 0 ")
                    .append(chart.width())
                    .append(" ")
                    .append(chart.height())
                    .append("\"><rect width=\"100%\" height=\"100%\" fill=\"#0b1220\"/>");
            text(chart.title(), 20, 16, chart.width() - 40, 72, false, 24, 32);
            if (chart.xLabel() != null && !chart.xLabel().isBlank()) {
                text(chart.xLabel(), left, chart.height() - 40, right - left, 36, true, 16, 20);
            }
            if (chart.yLabel() != null && !chart.yLabel().isBlank()) {
                text(chart.yLabel(), 4, 80, 78, 76, false, 12, 16);
            }
        }

        void categories(int count, Scale y) {
            line(left, top, left, bottom, 2, 1);
            line(left, bottom, right, bottom, 2, 1);
            for (int tick = 0; tick <= 4; tick++) {
                double value = y.low + (y.high - y.low) * tick / 4, py = y.at(value);
                line(left, py, right, py, 2, 0.5);
                text(tickNumber(value), 2, py - 14, 80, 28, false, 12, 16);
            }
            int interval = Math.max(1, (int) Math.ceil(count / 12.0));
            for (int index = 0; index < count; index += interval) {
                double center = left + (index + 0.5) * (right - left) / count;
                text(Integer.toString(index + 1), center - 24, bottom + 8, 48, 28, true, 12, 16);
            }
        }

        void axes(Scale x, Scale y) {
            line(left, top, left, bottom, 2, 1);
            line(left, bottom, right, bottom, 2, 1);
            for (int tick = 0; tick <= 4; tick++) {
                double value = y.low + (y.high - y.low) * tick / 4, py = y.at(value);
                line(left, py, right, py, 2, 0.5);
                text(tickNumber(value), 2, py - 14, 80, 28, false, 12, 16);
                double xv = x.low + (x.high - x.low) * tick / 4, px = x.at(xv);
                text(
                        tickNumber(xv),
                        Math.max(left - 32, Math.min(right - 64, px - 32)),
                        bottom + 8,
                        64,
                        28,
                        true,
                        12,
                        16);
            }
        }

        void rect(double x, double y, double width, double height, int color, double opacity) {
            safe(x, y, width, height);
            svg.append("<rect x=\"")
                    .append(number(x))
                    .append("\" y=\"")
                    .append(number(y))
                    .append("\" width=\"")
                    .append(number(width))
                    .append("\" height=\"")
                    .append(number(height))
                    .append("\" fill=\"")
                    .append(COLORS[Math.floorMod(color, COLORS.length)])
                    .append("\" opacity=\"")
                    .append(number(opacity))
                    .append("\"/>");
        }

        void line(double x1, double y1, double x2, double y2, int color, double width) {
            safe(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
            svg.append("<line x1=\"")
                    .append(number(x1))
                    .append("\" y1=\"")
                    .append(number(y1))
                    .append("\" x2=\"")
                    .append(number(x2))
                    .append("\" y2=\"")
                    .append(number(y2))
                    .append("\" stroke=\"")
                    .append(COLORS[Math.floorMod(color, COLORS.length)])
                    .append("\" stroke-width=\"")
                    .append(number(width))
                    .append("\"/>");
        }

        void circle(double x, double y, double radius, int color) {
            safe(x - radius, y - radius, radius * 2, radius * 2);
            svg.append("<circle cx=\"")
                    .append(number(x))
                    .append("\" cy=\"")
                    .append(number(y))
                    .append("\" r=\"")
                    .append(number(radius))
                    .append("\" fill=\"")
                    .append(COLORS[Math.floorMod(color, COLORS.length)])
                    .append("\"/>");
        }

        void polygon(List<Point> points, int color, double opacity) {
            svg.append("<polygon points=\"");
            for (Point point : points) {
                safe(point.x, point.y, 0, 0);
                svg.append(number(point.x)).append(',').append(number(point.y)).append(' ');
            }
            svg.append("\" fill=\"")
                    .append(COLORS[Math.floorMod(color, COLORS.length)])
                    .append("\" opacity=\"")
                    .append(number(opacity))
                    .append("\"/>");
        }

        void text(
                String value,
                double x,
                double y,
                double width,
                double height,
                boolean centered,
                int minimum,
                int maximum) {
            if (value == null || value.isBlank()) {
                return;
            }
            safe(x, y, width, height);
            SafeVisualSvgRenderer.text(
                    svg,
                    new VisualElement(
                            "",
                            VisualElementType.ANNOTATION,
                            value,
                            (int) x,
                            (int) y,
                            (int) width,
                            (int) height,
                            0,
                            false,
                            false),
                    centered,
                    minimum,
                    maximum);
        }

        void badge(String label, double centerX, double centerY) {
            double x = centerX - 18, y = centerY - 14;
            safe(x, y, 36, 28);
            svg.append("<rect x=\"")
                    .append(number(x))
                    .append("\" y=\"")
                    .append(number(y))
                    .append(
                            "\" width=\"36\" height=\"28\" rx=\"5\" fill=\"#0b1220\" opacity=\"0.95\"/>");
            text(label, x, y, 36, 28, true, 12, 16);
        }

        void mark(
                double x,
                double y,
                double width,
                double height,
                List<Integer> indexes,
                String description) {
            double left = Math.max(0, x),
                    top = Math.max(0, y),
                    right = Math.min(chart.width(), x + width),
                    bottom = Math.min(chart.height(), y + height);
            safe(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
            if (!indexes.isEmpty()) {
                marks.add(
                        new VisualChartPlot.Mark(
                                chart.x() + left,
                                chart.y() + top,
                                Math.max(0, right - left),
                                Math.max(0, bottom - top),
                                indexes,
                                description));
            }
        }

        void safe(double x, double y, double width, double height) {
            if (!Double.isFinite(x)
                    || !Double.isFinite(y)
                    || !Double.isFinite(width)
                    || !Double.isFinite(height)
                    || x < -0.01
                    || y < -0.01
                    || width < 0
                    || height < 0
                    || x + width > chart.width() + 0.01
                    || y + height > chart.height() + 0.01) {
                throw invalid();
            }
        }

        Result finish() {
            svg.append("</svg>");
            if (svg.toString().getBytes(StandardCharsets.UTF_8).length
                            > SafeVisualSvgRenderer.MAX_BYTES
                    || marks.size() > 500) {
                throw invalid();
            }
            var rows =
                    chart.rows().stream()
                            .map(
                                    row ->
                                            new VisualChartPlot.DataRow(
                                                    row.label(),
                                                    row.series(),
                                                    row.source(),
                                                    row.target(),
                                                    row.parent(),
                                                    row.values()))
                            .toList();
            return new Result(
                    svg.toString(),
                    new VisualChartPlot(
                            chart.kind().name(),
                            chart.x(),
                            chart.y(),
                            chart.width(),
                            chart.height(),
                            chart.title(),
                            chart.xLabel(),
                            chart.yLabel(),
                            chart.unit(),
                            chart.conditions(),
                            chart.dataOrigin().name(),
                            calculation,
                            rows,
                            marks));
        }
    }
}
