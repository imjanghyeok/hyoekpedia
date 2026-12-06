package com.imjanghyeog.knowledgeos.visual.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import org.junit.jupiter.api.Test;

class SimulationEngineTests {
    private static VisualSimulation.Input array(
            List<Double> values, Double capacity, Double target) {
        return new VisualSimulation.Input(values, capacity, target, null, null, List.of(), null);
    }

    private static SimulationTrace calculate(
            VisualSimulation.Kind kind, VisualSimulation.Input input) {
        return SimulationEngine.calculate(kind, input, 1000, 640);
    }

    @Test
    void sortPreservesPermutationAndEqualValueOrderAcrossRandomInputs() {
        var random = new Random(71);
        for (int trial = 0; trial < 40; trial++) {
            List<Double> values = random.ints(16, -5, 6).mapToObj(v -> (double) v).toList();
            var result = calculate(VisualSimulation.Kind.SORT, array(values, null, null));
            assertThat(result.outcome().values()).isEqualTo(values.stream().sorted().toList());
            List<Integer> ordinals = result.outcome().assignments();
            for (int i = 1; i < ordinals.size(); i++) {
                if (result.outcome().values().get(i).doubleValue()
                        == result.outcome().values().get(i - 1).doubleValue()) {
                    assertThat(ordinals.get(i)).isGreaterThan(ordinals.get(i - 1));
                }
            }
            assertGeometry(result);
        }
        var descending = java.util.stream.IntStream.range(0, 16).mapToObj(i -> 16.0 - i).toList();
        assertThat(calculate(VisualSimulation.Kind.SORT, array(descending, null, null)).frames())
                .hasSize(256);
        assertThat(
                        calculate(VisualSimulation.Kind.SORT, array(List.of(), null, null))
                                .outcome()
                                .values())
                .isEmpty();
    }

    @Test
    void binarySearchReturnsTheFirstDuplicateAndReportsMissingOrEmptyInputs() {
        var input = array(List.of(-1.0, 2.0, 2.0, 2.0, 9.0), null, 2.0);
        assertThat(calculate(VisualSimulation.Kind.BINARY_SEARCH, input).outcome().foundIndex())
                .isEqualTo(1);
        assertThat(
                        calculate(
                                        VisualSimulation.Kind.BINARY_SEARCH,
                                        array(input.values(), null, 3.0))
                                .outcome()
                                .foundIndex())
                .isEqualTo(-1);
        assertThat(
                        calculate(VisualSimulation.Kind.BINARY_SEARCH, array(List.of(), null, 1.0))
                                .outcome()
                                .foundIndex())
                .isEqualTo(-1);
        assertThatThrownBy(
                        () ->
                                calculate(
                                        VisualSimulation.Kind.BINARY_SEARCH,
                                        array(List.of(2.0, 1.0), null, 1.0)))
                .isInstanceOf(VisualExplanationException.class);
    }

    @Test
    void lruCountsRealHitsEvictsTheLeastRecentAndTreatsSignedZeroAsOneIntegerKey() {
        var result =
                calculate(
                        VisualSimulation.Kind.LRU,
                        array(List.of(1.0, 2.0, 1.0, 3.0, 2.0), 2.0, null));
        assertThat(result.outcome().values()).containsExactly(2.0, 3.0);
        assertThat(result.outcome().metrics())
                .containsEntry("hits", 1.0)
                .containsEntry("misses", 4.0);
        var zeros = calculate(VisualSimulation.Kind.LRU, array(List.of(-0.0, 0.0, 1.0), 2.0, null));
        assertThat(zeros.outcome().values()).containsExactly(1.0, 0.0);
        assertThat(zeros.outcome().metrics()).containsEntry("hits", 1.0);
        assertThat(
                        calculate(VisualSimulation.Kind.LRU, array(List.of(), 1.0, null))
                                .outcome()
                                .values())
                .isEmpty();
    }

    @Test
    void hashCollisionsPreserveUniqueNegativeKeysAndSearchOnlyTheirBucket() {
        var result =
                calculate(
                        VisualSimulation.Kind.HASH_TABLE,
                        array(List.of(-1.0, 3.0, 7.0, 3.0), 4.0, 7.0));
        assertThat(result.outcome().values()).containsExactly(-1.0, 3.0, 7.0);
        assertThat(result.outcome().foundIndex()).isEqualTo(3);
        assertThat(result.outcome().metrics()).containsEntry("size", 3.0);
        assertThat(
                        calculate(VisualSimulation.Kind.HASH_TABLE, array(List.of(-1.0), 4.0, 8.0))
                                .outcome()
                                .foundIndex())
                .isEqualTo(-1);
        assertGeometry(result);
    }

    @Test
    void graphTraversalHandlesCyclesDisconnectedNodesAndDeterministicNeighborOrder() {
        var edges = List.of(edge(0, 2, 1), edge(0, 1, 1), edge(1, 2, 1), edge(2, 0, 1));
        var input = graph(4, edges);
        var bfs = calculate(VisualSimulation.Kind.BFS, input);
        assertThat(bfs.outcome().values()).containsExactly(0.0, 1.0, 2.0);
        assertThat(bfs.outcome().metrics())
                .containsEntry("distance:2", 1.0)
                .doesNotContainKey("distance:3");
        var dfs = calculate(VisualSimulation.Kind.DFS, input);
        assertThat(dfs.outcome().values()).containsExactly(0.0, 1.0, 2.0);
        assertThat(dfs.outcome().metrics()).isEmpty();
        assertThat(calculate(VisualSimulation.Kind.DFS, input)).isEqualTo(dfs);
        assertGeometry(bfs);
        assertGeometry(dfs);
        assertThat(
                        calculate(
                                        VisualSimulation.Kind.BFS,
                                        new VisualSimulation.Input(
                                                List.of(), null, null, 0.0, null, List.of(), null))
                                .outcome()
                                .values())
                .isEmpty();
    }

    @Test
    void dijkstraDistancesMatchIndependentAllPairsRelaxation() {
        var random = new Random(83);
        for (int trial = 0; trial < 30; trial++) {
            int n = 6;
            double[][] expected = new double[n][n];
            var edges = new ArrayList<VisualSimulation.Edge>();
            for (int i = 0; i < n; i++) {
                java.util.Arrays.fill(expected[i], Double.POSITIVE_INFINITY);
                expected[i][i] = 0;
                for (int j = 0; j < n; j++) {
                    if (i != j && random.nextBoolean()) {
                        double weight = random.nextInt(5);
                        expected[i][j] = weight;
                        edges.add(edge(i, j, weight));
                    }
                }
            }
            for (int k = 0; k < n; k++) {
                for (int i = 0; i < n; i++) {
                    for (int j = 0; j < n; j++) {
                        expected[i][j] = Math.min(expected[i][j], expected[i][k] + expected[k][j]);
                    }
                }
            }
            var result = calculate(VisualSimulation.Kind.DIJKSTRA, graph(n, edges));
            for (int i = 0; i < n; i++) {
                if (Double.isFinite(expected[0][i])) {
                    assertThat(result.outcome().metrics())
                            .containsEntry("distance:" + i, expected[0][i]);
                } else {
                    assertThat(result.outcome().metrics()).doesNotContainKey("distance:" + i);
                }
            }
            assertGeometry(result);
            assertThat(calculate(VisualSimulation.Kind.DIJKSTRA, graph(n, edges)))
                    .isEqualTo(result);
        }
    }

    @Test
    void hashRingMovesOnlyKeysWhoseOwnersChangeAndPreservesExistingVirtualPoints() {
        List<Double> keys =
                java.util.stream.IntStream.range(-8, 8).mapToObj(i -> (double) i).toList();
        var initial = ring(keys, "NONE", null);
        var added = ring(keys, "ADD", null);
        var removed = ring(keys, "REMOVE", 1.0);
        int moved = 0;
        for (int i = 0; i < keys.size(); i++) {
            int prior = initial.outcome().assignments().get(i),
                    next = added.outcome().assignments().get(i);
            if (prior != next) {
                moved++;
                assertThat(next).isEqualTo(3);
            }
            if (prior != 1) {
                assertThat(removed.outcome().assignments().get(i)).isEqualTo(prior);
            } else {
                assertThat(removed.outcome().assignments().get(i)).isNotEqualTo(1);
            }
        }
        assertThat(added.outcome().metrics()).containsEntry("moved", (double) moved);
        var oldPoints = initial.frames().getFirst().cells();
        var newPoints = added.frames().getLast().cells();
        assertThat(newPoints).containsAll(oldPoints);
        assertGeometry(initial);
        assertGeometry(added);
        assertGeometry(removed);
    }

    @Test
    void boundsRejectFractionalParametersNegativeWeightsUnknownFieldsAndAmbiguousEdges() {
        assertThatThrownBy(() -> array(List.of(0.5), null, null))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> array(List.of(Double.NaN), null, null))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () -> calculate(VisualSimulation.Kind.LRU, array(List.of(1.0), 1.5, null)))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> edge(0, 1, -1)).isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                calculate(
                                        VisualSimulation.Kind.BFS,
                                        graph(2, List.of(edge(0, 1, 1), edge(-0.0, 1, 2)))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                calculate(
                                        VisualSimulation.Kind.BFS,
                                        graph(2, List.of(edge(0, -0.0, 1)))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                new VisualSimulation.Input(
                                        List.of(),
                                        null,
                                        null,
                                        2.0,
                                        0.0,
                                        java.util.Arrays.asList((VisualSimulation.Edge) null),
                                        null))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                array(List.of(), null, null)
                                        .rejectUnexpectedField("script", "secret"))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () -> calculate(VisualSimulation.Kind.SORT, array(List.of(1.0), 2.0, null)))
                .isInstanceOf(VisualExplanationException.class);
    }

    private static SimulationTrace ring(List<Double> keys, String mode, Double target) {
        return calculate(
                VisualSimulation.Kind.CONSISTENT_HASHING,
                new VisualSimulation.Input(keys, 3.0, target, null, null, List.of(), mode));
    }

    private static VisualSimulation.Input graph(int vertices, List<VisualSimulation.Edge> edges) {
        return new VisualSimulation.Input(
                List.of(), null, null, (double) vertices, 0.0, edges, null);
    }

    private static VisualSimulation.Edge edge(double from, double to, double weight) {
        return new VisualSimulation.Edge(from, to, weight);
    }

    private static void assertGeometry(SimulationTrace result) {
        assertThat(result.frames().size()).isBetween(1, 256);
        for (var frame : result.frames()) {
            assertThat(frame.codeLine()).isBetween(0, result.pseudocode().size() - 1);
            assertThat(frame.cells().stream().map(SimulationTrace.Cell::key))
                    .doesNotHaveDuplicates();
            for (var cell : frame.cells()) {
                assertThat(Double.isFinite(cell.value())).isTrue();
                assertThat(cell.x()).isBetween(0.0, 1000.0);
                assertThat(cell.y()).isBetween(0.0, 640.0);
                assertThat(cell.width()).isPositive();
                assertThat(cell.height()).isPositive();
                assertThat(cell.x() + cell.width()).isLessThanOrEqualTo(1000.01);
                assertThat(cell.y() + cell.height()).isLessThanOrEqualTo(640.01);
            }
            for (var link : frame.links()) {
                assertThat(link.x1()).isBetween(0.0, 1000.0);
                assertThat(link.x2()).isBetween(0.0, 1000.0);
                assertThat(link.y1()).isBetween(0.0, 640.0);
                assertThat(link.y2()).isBetween(0.0, 640.0);
            }
        }
    }
}
