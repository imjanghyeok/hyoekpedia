package com.imjanghyeog.knowledgeos.visual.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import java.util.ArrayList;
import java.util.List;
import com.imjanghyeog.knowledgeos.visual.domain.SimulationWorkload;
import com.imjanghyeog.knowledgeos.visual.domain.SimulationKafka;
import com.imjanghyeog.knowledgeos.visual.domain.SimulationProgram;
import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import org.junit.jupiter.api.Test;

class SimulationSystemTests {
    private static VisualSimulation.Input input(
            SimulationWorkload workload, SimulationKafka kafka, SimulationProgram program) {
        return new VisualSimulation.Input(
                List.of(), null, null, null, null, List.of(), null, List.of(), workload, kafka,
                program);
    }

    private static SimulationTrace run(VisualSimulation.Kind kind, VisualSimulation.Input input) {
        var trace = SimulationEngine.calculate(kind, input, 800, 480);
        for (var frame : trace.frames()) {
            for (var cell : frame.cells()) {
                assertThat(cell.x()).isGreaterThanOrEqualTo(0);
                assertThat(cell.y()).isGreaterThanOrEqualTo(88);
                assertThat(cell.x() + cell.width()).isLessThanOrEqualTo(800.01);
                assertThat(cell.y() + cell.height()).isLessThanOrEqualTo(480.01);
            }
        }
        var definition =
                new VisualSimulation(
                        "private-system-id",
                        kind,
                        0,
                        0,
                        800,
                        480,
                        "한글 시스템",
                        null,
                        false,
                        false,
                        input);
        assertThat(SimulationRenderer.preview(definition).svg())
                .doesNotContain("private-system-id");
        return trace;
    }

    private static SimulationWorkload.Request request(double arrival, double duration) {
        return new SimulationWorkload.Request(arrival, duration);
    }

    @Test
    void loadPoliciesAccountForCompletionTiesOriginalOrderAndActualConcurrentLeases() {
        var requests = List.of(request(0, 100), request(0, 1), request(1, 100), request(2, 100));
        var least =
                run(
                        VisualSimulation.Kind.LOAD_BALANCER,
                        input(
                                new SimulationWorkload(
                                        SimulationWorkload.Policy.LEAST_CONNECTIONS,
                                        2.0,
                                        List.of(),
                                        requests),
                                null,
                                null));
        assertThat(least.outcome().assignments()).containsExactly(0, 1, 1, 0);
        assertThat(least.outcome().values()).containsExactly(2.0, 2.0);
        assertThat(least.outcome().metrics())
                .containsEntry("peakConcurrent", 3.0)
                .containsEntry("finishedMillis", 102.0);
        var unsorted = List.of(request(20, 1), request(0, 1), request(10, 1));
        assertThat(
                        run(
                                        VisualSimulation.Kind.LOAD_BALANCER,
                                        input(
                                                new SimulationWorkload(
                                                        SimulationWorkload.Policy.RR,
                                                        2.0,
                                                        List.of(),
                                                        unsorted),
                                                null,
                                                null))
                                .outcome()
                                .assignments())
                .containsExactly(0, 0, 1);
        var weighted =
                run(
                        VisualSimulation.Kind.LOAD_BALANCER,
                        input(
                                new SimulationWorkload(
                                        SimulationWorkload.Policy.WEIGHTED_RR,
                                        3.0,
                                        List.of(3.0, 1.0, 1.0),
                                        List.of(
                                                request(0, 10),
                                                request(0, 10),
                                                request(0, 10),
                                                request(0, 10),
                                                request(0, 10))),
                                null,
                                null));
        assertThat(weighted.outcome().assignments()).containsExactly(0, 1, 0, 2, 0);
        assertThat(weighted.outcome().values()).containsExactly(3.0, 1.0, 1.0);
        assertThat(
                        run(
                                        VisualSimulation.Kind.LOAD_BALANCER,
                                        input(
                                                new SimulationWorkload(
                                                        SimulationWorkload.Policy.RR,
                                                        8.0,
                                                        List.of(),
                                                        List.of()),
                                                null,
                                                null))
                                .outcome()
                                .metrics())
                .containsEntry("finishedMillis", 0.0)
                .containsEntry("peakConcurrent", 0.0);
        var maximum =
                java.util.stream.IntStream.range(0, 16)
                        .mapToObj(i -> request(60000, 60000))
                        .toList();
        assertThat(
                        run(
                                        VisualSimulation.Kind.LOAD_BALANCER,
                                        input(
                                                new SimulationWorkload(
                                                        SimulationWorkload.Policy.RR,
                                                        8.0,
                                                        List.of(),
                                                        maximum),
                                                null,
                                                null))
                                .outcome()
                                .metrics())
                .containsEntry("finishedMillis", 120000.0);
    }

    @Test
    void kafkaEveryAllowedSizeHasExactUniqueContiguousOrRoundRobinOwnershipAndIdleCounts() {
        for (var policy : SimulationKafka.Policy.values()) {
            for (int partitions = 1; partitions <= 16; partitions++) {
                for (int consumers = 1; consumers <= 8; consumers++) {
                    var trace =
                            run(
                                    VisualSimulation.Kind.KAFKA,
                                    input(
                                            null,
                                            new SimulationKafka(
                                                    policy,
                                                    (double) partitions,
                                                    (double) consumers),
                                            null));
                    var expected = new ArrayList<Integer>();
                    if (policy == SimulationKafka.Policy.ROUND_ROBIN) {
                        for (int p = 0; p < partitions; p++) {
                            expected.add(p % consumers);
                        }
                    } else {
                        for (int c = 0; c < consumers; c++) {
                            for (int p = 0;
                                    p
                                            < partitions / consumers
                                                    + (c < partitions % consumers ? 1 : 0);
                                    p++) {
                                expected.add(c);
                            }
                        }
                    }
                    assertThat(trace.outcome().assignments()).isEqualTo(expected);
                    assertThat(
                                    trace.outcome().values().stream()
                                            .mapToDouble(Double::doubleValue)
                                            .sum())
                            .isEqualTo(partitions);
                    assertThat(trace.outcome().metrics())
                            .containsEntry(
                                    "idleConsumers", (double) Math.max(0, consumers - partitions));
                }
            }
        }
    }

    private static SimulationProgram.Task task(
            SimulationProgram.Kind kind, String name, Double delay, Double... children) {
        return new SimulationProgram.Task(kind, name, delay, List.of(children));
    }

    @Test
    void eventLoopDrainsMicrotasksAfterRootsAndEachTimerAndRunsNestedSyncOnStack() {
        var program =
                new SimulationProgram(
                        List.of(
                                task(SimulationProgram.Kind.SYNC, "root", null, 1.0, 2.0, 3.0),
                                task(SimulationProgram.Kind.MICROTASK, "micro1", null, 4.0),
                                task(SimulationProgram.Kind.TIMER, "timer1", 0.0, 5.0),
                                task(SimulationProgram.Kind.SYNC, "nested", null),
                                task(SimulationProgram.Kind.MICROTASK, "micro2", null),
                                task(SimulationProgram.Kind.MICROTASK, "timerMicro", null),
                                task(SimulationProgram.Kind.TIMER, "timer2", 0.0),
                                task(SimulationProgram.Kind.SYNC, "end", null)));
        var trace = run(VisualSimulation.Kind.EVENT_LOOP, input(null, null, program));
        assertThat(trace.outcome().assignments()).containsExactly(0, 3, 7, 1, 4, 2, 5, 6);
        assertThat(trace.outcome().metrics())
                .containsEntry("finishedMillis", 0.0)
                .containsEntry("maxStack", 2.0);
        assertThat(
                        run(
                                        VisualSimulation.Kind.EVENT_LOOP,
                                        input(null, null, new SimulationProgram(List.of())))
                                .outcome()
                                .values())
                .isEmpty();
        for (var kind : SimulationProgram.Kind.values()) {
            var tasks = new ArrayList<SimulationProgram.Task>();
            for (int i = 0; i < 16; i++) {
                tasks.add(
                        task(
                                kind,
                                "가나다라마바사아자차카타",
                                kind == SimulationProgram.Kind.TIMER ? 60000.0 : null));
            }
            var maximum =
                    run(
                            VisualSimulation.Kind.EVENT_LOOP,
                            input(null, null, new SimulationProgram(tasks)));
            assertThat(maximum.outcome().assignments()).hasSize(16);
            for (var frame : maximum.frames()) {
                for (var cell : frame.cells()) {
                    assertThat(
                                    SimulationRenderer.font(cell)
                                            * SafeVisualSvgRenderer.textUnits(cell.label()))
                            .isLessThanOrEqualTo(cell.width() - 8 + 0.01);
                }
            }
        }
        var nestedTimers = new ArrayList<SimulationProgram.Task>();
        for (int i = 0; i < 16; i++) {
            nestedTimers.add(
                    task(
                            SimulationProgram.Kind.TIMER,
                            "T" + i,
                            60000.0,
                            i == 15 ? new Double[0] : new Double[] {(double) i + 1}));
        }
        assertThat(
                        run(
                                        VisualSimulation.Kind.EVENT_LOOP,
                                        input(null, null, new SimulationProgram(nestedTimers)))
                                .outcome()
                                .metrics())
                .containsEntry("finishedMillis", 960000.0);
    }

    @Test
    void rejectsUnboundedAmbiguousAndCrossKindConfigurations() {
        assertThatThrownBy(() -> new SimulationWorkload.Request(0.5, 1.0))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                new SimulationWorkload(
                                        SimulationWorkload.Policy.WEIGHTED_RR,
                                        2.0,
                                        List.of(1.0),
                                        List.of()))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> new SimulationKafka(SimulationKafka.Policy.RANGE, 17.0, 1.0))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                new SimulationProgram(
                                        List.of(
                                                task(SimulationProgram.Kind.SYNC, "A", null, 1.0),
                                                task(SimulationProgram.Kind.SYNC, "B", null, 0.0))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                new SimulationProgram(
                                        List.of(
                                                task(SimulationProgram.Kind.SYNC, "A", null, 2.0),
                                                task(SimulationProgram.Kind.SYNC, "B", null, 2.0),
                                                task(SimulationProgram.Kind.SYNC, "C", null))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                new SimulationProgram(
                                        List.of(task(SimulationProgram.Kind.SYNC, "A", null, 0.5))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                new SimulationProgram(
                                        List.of(
                                                task(
                                                        SimulationProgram.Kind.SYNC,
                                                        "<script>",
                                                        null))))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                run(
                                        VisualSimulation.Kind.SORT,
                                        input(
                                                null,
                                                new SimulationKafka(
                                                        SimulationKafka.Policy.RANGE, 1.0, 1.0),
                                                null)))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> run(VisualSimulation.Kind.EVENT_LOOP, input(null, null, null)))
                .isInstanceOf(VisualExplanationException.class);
    }
}
