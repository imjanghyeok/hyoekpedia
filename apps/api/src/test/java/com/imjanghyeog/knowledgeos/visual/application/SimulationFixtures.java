package com.imjanghyeog.knowledgeos.visual.application;

import java.util.List;
import com.imjanghyeog.knowledgeos.visual.domain.SimulationWorkload;
import com.imjanghyeog.knowledgeos.visual.domain.SimulationKafka;
import com.imjanghyeog.knowledgeos.visual.domain.SimulationProgram;
import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;

/** Synthetic teaching inputs only; never owner manuscripts or measurements. */
public final class SimulationFixtures {
    private SimulationFixtures() {}

    public static VisualSimulation simulation(VisualSimulation.Kind kind) {
        VisualSimulation.Input input =
                switch (kind) {
                    case BTREE, BPLUS_TREE ->
                            new VisualSimulation.Input(
                                    List.of(),
                                    null,
                                    null,
                                    null,
                                    null,
                                    List.of(),
                                    null,
                                    List.of(
                                            new VisualSimulation.Operation(
                                                    VisualSimulation.Action.INSERT, 1.0),
                                            new VisualSimulation.Operation(
                                                    VisualSimulation.Action.INSERT, 2.0),
                                            new VisualSimulation.Operation(
                                                    VisualSimulation.Action.INSERT, 3.0),
                                            new VisualSimulation.Operation(
                                                    VisualSimulation.Action.INSERT, 4.0)));
                    case LOAD_BALANCER ->
                            new VisualSimulation.Input(
                                    List.of(),
                                    null,
                                    null,
                                    null,
                                    null,
                                    List.of(),
                                    null,
                                    List.of(),
                                    new SimulationWorkload(
                                            SimulationWorkload.Policy.RR,
                                            3.0,
                                            List.of(),
                                            List.of(new SimulationWorkload.Request(0.0, 20.0))),
                                    null,
                                    null);
                    case KAFKA ->
                            new VisualSimulation.Input(
                                    List.of(),
                                    null,
                                    null,
                                    null,
                                    null,
                                    List.of(),
                                    null,
                                    List.of(),
                                    null,
                                    new SimulationKafka(SimulationKafka.Policy.RANGE, 8.0, 3.0),
                                    null);
                    case EVENT_LOOP ->
                            new VisualSimulation.Input(
                                    List.of(),
                                    null,
                                    null,
                                    null,
                                    null,
                                    List.of(),
                                    null,
                                    List.of(),
                                    null,
                                    null,
                                    new SimulationProgram(
                                            List.of(
                                                    new SimulationProgram.Task(
                                                            SimulationProgram.Kind.SYNC,
                                                            "sync",
                                                            null,
                                                            List.of()),
                                                    new SimulationProgram.Task(
                                                            SimulationProgram.Kind.MICROTASK,
                                                            "micro",
                                                            null,
                                                            List.of()),
                                                    new SimulationProgram.Task(
                                                            SimulationProgram.Kind.TIMER,
                                                            "timer",
                                                            0.0,
                                                            List.of()))));
                    case SORT ->
                            new VisualSimulation.Input(
                                    List.of(4.0, 2.0, 2.0, -1.0),
                                    null,
                                    null,
                                    null,
                                    null,
                                    List.of(),
                                    null);
                    case BINARY_SEARCH ->
                            new VisualSimulation.Input(
                                    List.of(-1.0, 2.0, 2.0, 4.0),
                                    null,
                                    2.0,
                                    null,
                                    null,
                                    List.of(),
                                    null);
                    case BFS, DFS, DIJKSTRA ->
                            new VisualSimulation.Input(
                                    List.of(),
                                    null,
                                    null,
                                    4.0,
                                    0.0,
                                    List.of(
                                            new VisualSimulation.Edge(0.0, 1.0, 2.0),
                                            new VisualSimulation.Edge(0.0, 2.0, 5.0),
                                            new VisualSimulation.Edge(1.0, 2.0, 1.0)),
                                    null);
                    case HASH_TABLE ->
                            new VisualSimulation.Input(
                                    List.of(-1.0, 3.0, 7.0), 4.0, 7.0, null, null, List.of(), null);
                    case LRU ->
                            new VisualSimulation.Input(
                                    List.of(1.0, 2.0, 1.0, 3.0, 2.0),
                                    2.0,
                                    null,
                                    null,
                                    null,
                                    List.of(),
                                    null);
                    case CONSISTENT_HASHING ->
                            new VisualSimulation.Input(
                                    List.of(-1.0, 0.0, 1.0, 2.0, 3.0),
                                    3.0,
                                    null,
                                    null,
                                    null,
                                    List.of(),
                                    "ADD");
                };
        return new VisualSimulation(
                "PRIVATE_SIM_" + kind,
                kind,
                40,
                160,
                1000,
                640,
                "Synthetic " + kind,
                "Illustrative only",
                false,
                false,
                input);
    }
}
