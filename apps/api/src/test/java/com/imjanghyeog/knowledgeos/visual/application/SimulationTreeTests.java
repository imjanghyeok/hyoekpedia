package com.imjanghyeog.knowledgeos.visual.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.TreeSet;

import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.TreeNode;
import org.junit.jupiter.api.Test;

class SimulationTreeTests {
    private static final List<VisualSimulation.Kind> KINDS =
            List.of(VisualSimulation.Kind.BTREE, VisualSimulation.Kind.BPLUS_TREE);

    private static VisualSimulation.Input input(List<VisualSimulation.Operation> operations) {
        return new VisualSimulation.Input(
                List.of(), null, null, null, null, List.of(), null, operations);
    }

    private static VisualSimulation.Operation op(VisualSimulation.Action action, int key) {
        return new VisualSimulation.Operation(action, (double) key);
    }

    @Test
    void randomizedOperationsMatchIndependentSetAndEveryCompletedTreeInvariant() {
        for (var kind : KINDS) {
            double borrows = 0, merges = 0;
            for (int trial = 0; trial < 120; trial++) {
                var random = new Random(1200L + trial);
                var operations = new ArrayList<VisualSimulation.Operation>();
                var expected = new TreeSet<Integer>();
                int hits = 0;
                for (int i = 0; i < 32; i++) {
                    int key = random.nextInt(12) - 6;
                    var action = VisualSimulation.Action.values()[random.nextInt(3)];
                    operations.add(op(action, key));
                    if (action == VisualSimulation.Action.SELECT && expected.contains(key)) {
                        hits++;
                    }
                    if (action == VisualSimulation.Action.INSERT) {
                        expected.add(key);
                    }
                    if (action == VisualSimulation.Action.DELETE) {
                        expected.remove(key);
                    }
                }
                var result = SimulationEngine.calculate(kind, input(operations), 800, 480);
                assertThat(result.outcome().values())
                        .isEqualTo(expected.stream().map(Integer::doubleValue).toList());
                assertThat(result.outcome().metrics().get("selectHits")).isEqualTo((double) hits);
                borrows += result.outcome().metrics().get("borrows");
                merges += result.outcome().metrics().get("merges");
                var current = new TreeSet<Integer>();
                int completed = 0;
                for (var frame : result.frames()) {
                    frame.cells()
                            .forEach(
                                    cell -> {
                                        assertThat(cell.x()).isGreaterThanOrEqualTo(0);
                                        assertThat(cell.y()).isGreaterThanOrEqualTo(0);
                                        assertThat(cell.x() + cell.width())
                                                .isLessThanOrEqualTo(800);
                                        assertThat(cell.y() + cell.height())
                                                .isLessThanOrEqualTo(480);
                                    });
                    if (!frame.action().equals("작업 완료")) {
                        continue;
                    }
                    var operation = operations.get(completed++);
                    if (operation.action() == VisualSimulation.Action.INSERT) {
                        current.add(operation.key().intValue());
                    }
                    if (operation.action() == VisualSimulation.Action.DELETE) {
                        current.remove(operation.key().intValue());
                    }
                    verify(frame.tree(), kind, current);
                }
                assertThat(completed).isEqualTo(32);
                assertThat(SimulationEngine.calculate(kind, input(operations), 800, 480))
                        .isEqualTo(result);
            }
            assertThat(borrows).isGreaterThan(0);
            assertThat(merges).isGreaterThan(0);
        }
    }

    @Test
    void ascendingAndDescendingFullDeletionShrinkBackToEmptyRoot() {
        for (var kind : KINDS) {
            for (boolean reverse : List.of(false, true)) {
                var operations = new ArrayList<VisualSimulation.Operation>();
                for (int i = 0; i < 16; i++) {
                    operations.add(op(VisualSimulation.Action.INSERT, reverse ? 15 - i : i));
                }
                for (int i = 0; i < 16; i++) {
                    operations.add(op(VisualSimulation.Action.DELETE, i));
                }
                var result = SimulationEngine.calculate(kind, input(operations), 800, 480);
                assertThat(result.outcome().values()).isEmpty();
                assertThat(result.outcome().metrics().get("splits")).isGreaterThan(0);
                assertThat(result.frames()).anyMatch(frame -> frame.action().equals("루트 축소"));
                verify(result.frames().getLast().tree(), kind, new TreeSet<>());
                assertThat(
                                SimulationRenderer.preview(
                                                new VisualSimulation(
                                                        "PRIVATE_ID",
                                                        kind,
                                                        0,
                                                        0,
                                                        800,
                                                        480,
                                                        "전체 삭제",
                                                        null,
                                                        false,
                                                        false,
                                                        input(operations)))
                                        .svg())
                        .contains("∅");
            }
        }
    }

    @Test
    void emptyDuplicateMissingAndBoundsHaveExplicitSemantics() {
        for (var kind : KINDS) {
            var result =
                    SimulationEngine.calculate(
                            kind,
                            input(
                                    List.of(
                                            op(VisualSimulation.Action.DELETE, 1),
                                            op(VisualSimulation.Action.INSERT, -1000000),
                                            op(VisualSimulation.Action.INSERT, -1000000),
                                            op(VisualSimulation.Action.SELECT, -1000000),
                                            op(VisualSimulation.Action.SELECT, 1000000))),
                            1000,
                            640);
            assertThat(result.outcome().values()).containsExactly(-1000000.0);
            assertThat(result.outcome().metrics().get("selectHits")).isEqualTo(1.0);
            assertThat(
                            SimulationEngine.calculate(kind, input(List.of()), 800, 480)
                                    .outcome()
                                    .values())
                    .isEmpty();
            var many = new ArrayList<VisualSimulation.Operation>();
            for (int i = 0; i < 17; i++) {
                many.add(op(VisualSimulation.Action.INSERT, i));
            }
            assertThatThrownBy(() -> SimulationEngine.calculate(kind, input(many), 800, 480))
                    .isInstanceOf(VisualExplanationException.class);
        }
        assertThatThrownBy(
                        () -> new VisualSimulation.Operation(VisualSimulation.Action.INSERT, 1.5))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                input(
                                        java.util.Collections.nCopies(
                                                33, op(VisualSimulation.Action.SELECT, 1))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                SimulationEngine.calculate(
                                        VisualSimulation.Kind.SORT,
                                        input(List.of(op(VisualSimulation.Action.SELECT, 1))),
                                        800,
                                        480))
                .isInstanceOf(VisualExplanationException.class);
    }

    private static void verify(
            SimulationTrace.TreeState state,
            VisualSimulation.Kind kind,
            TreeSet<Integer> expected) {
        var nodes = new HashMap<Integer, TreeNode>();
        state.nodes()
                .forEach(
                        node -> {
                            assertThat(nodes.put(node.ordinal(), node)).isNull();
                        });
        var actual = new TreeSet<Integer>();
        var depths = new TreeSet<Integer>();
        var leaves = new ArrayList<TreeNode>();
        walk(
                nodes.get(state.root()),
                true,
                kind,
                nodes,
                Long.MIN_VALUE,
                Long.MAX_VALUE,
                0,
                actual,
                depths,
                leaves);
        assertThat(actual).isEqualTo(expected);
        assertThat(depths).hasSize(1);
        if (kind == VisualSimulation.Kind.BPLUS_TREE) {
            for (int i = 0; i < leaves.size(); i++) {
                assertThat(leaves.get(i).next())
                        .isEqualTo(i + 1 < leaves.size() ? leaves.get(i + 1).ordinal() : null);
            }
        }
    }

    private static void walk(
            TreeNode node,
            boolean root,
            VisualSimulation.Kind kind,
            Map<Integer, TreeNode> nodes,
            long low,
            long high,
            int depth,
            TreeSet<Integer> actual,
            TreeSet<Integer> depths,
            List<TreeNode> leaves) {
        boolean plus = kind == VisualSimulation.Kind.BPLUS_TREE, leaf = node.children().isEmpty();
        assertThat(node.keys().size()).isLessThanOrEqualTo(3);
        if (!root) {
            assertThat(
                            leaf && plus
                                    ? node.keys().size()
                                    : plus ? node.children().size() : node.keys().size())
                    .isGreaterThanOrEqualTo(plus ? 2 : 1);
        }
        long previous = low;
        for (int key : node.keys()) {
            assertThat((long) key).isGreaterThanOrEqualTo(low).isLessThan(high);
            if (plus && leaf && key == low) {
            } else {
                assertThat((long) key).isGreaterThan(previous);
            }
            previous = key;
            if (!plus || leaf) {
                assertThat(actual.add(key)).isTrue();
            }
        }
        if (leaf) {
            depths.add(depth);
            leaves.add(node);
            return;
        }
        assertThat(node.children()).hasSize(node.keys().size() + 1);
        for (int i = 0; i < node.children().size(); i++) {
            TreeNode child = nodes.get(node.children().get(i));
            assertThat(child).isNotNull();
            if (plus && i > 0) {
                TreeNode first = child;
                while (!first.children().isEmpty()) {
                    first = nodes.get(first.children().getFirst());
                }
                assertThat(node.keys().get(i - 1)).isEqualTo(first.keys().getFirst());
            }
            walk(
                    child,
                    false,
                    kind,
                    nodes,
                    i == 0 ? low : node.keys().get(i - 1),
                    i == node.keys().size() ? high : node.keys().get(i),
                    depth + 1,
                    actual,
                    depths,
                    leaves);
        }
    }
}
