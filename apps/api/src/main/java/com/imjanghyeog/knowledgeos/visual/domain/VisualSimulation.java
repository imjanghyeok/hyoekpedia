package com.imjanghyeog.knowledgeos.visual.domain;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Private definition of a bounded application-owned teaching algorithm. */
@io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulation")
public record VisualSimulation(
        String id,
        Kind kind,
        int x,
        int y,
        int width,
        int height,
        String title,
        String conditions,
        boolean locked,
        boolean hidden,
        Input input) {
    public enum Kind {
        SORT,
        BINARY_SEARCH,
        BFS,
        DFS,
        DIJKSTRA,
        HASH_TABLE,
        LRU,
        CONSISTENT_HASHING,
        BTREE,
        BPLUS_TREE,
        LOAD_BALANCER,
        KAFKA,
        EVENT_LOOP
    }

    public VisualSimulation {
        required(id, 100);
        required(title, 80);
        if (conditions != null) {
            plain(conditions, 500);
        }
        if (kind == null
                || input == null
                || x < 0
                || y < 0
                || width < 800
                || height < 480
                || (long) x + width > 1080
                || (long) y + height > 1920) {
            throw invalid();
        }
        input.validate(kind);
    }

    @com.fasterxml.jackson.annotation.JsonAnySetter
    public void rejectUnexpectedField(String field, Object value) {
        throw invalid();
    }

    /** Doubles preserve fractional JSON input until explicit integer validation. */
    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationInput")
    public record Input(
            @io.swagger.v3.oas.annotations.media.ArraySchema(
                            maxItems = 16,
                            schema =
                                    @io.swagger.v3.oas.annotations.media.Schema(
                                            minimum = "-1000000",
                                            maximum = "1000000",
                                            description = "Finite integers; empty for graph kinds"))
                    List<Double> values,
            @io.swagger.v3.oas.annotations.media.Schema(
                            minimum = "1",
                            maximum = "8",
                            description = "Only hash buckets, LRU capacity or ring server count")
                    Double capacity,
            Double target,
            @io.swagger.v3.oas.annotations.media.Schema(minimum = "0", maximum = "12")
                    Double vertexCount,
            Double startVertex,
            @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 48) List<Edge> edges,
            @io.swagger.v3.oas.annotations.media.Schema(
                            allowableValues = {"NONE", "ADD", "REMOVE"},
                            description = "Only consistent hashing; other kinds reject this field")
                    String mode,
            @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 32)
                    List<Operation> operations,
            SimulationWorkload workload,
            SimulationKafka kafka,
            SimulationProgram program) {
        public Input(
                List<Double> values,
                Double capacity,
                Double target,
                Double vertexCount,
                Double startVertex,
                List<Edge> edges,
                String mode) {
            this(
                    values,
                    capacity,
                    target,
                    vertexCount,
                    startVertex,
                    edges,
                    mode,
                    List.of(),
                    null,
                    null,
                    null);
        }

        public Input(
                List<Double> values,
                Double capacity,
                Double target,
                Double vertexCount,
                Double startVertex,
                List<Edge> edges,
                String mode,
                List<Operation> operations) {
            this(
                    values,
                    capacity,
                    target,
                    vertexCount,
                    startVertex,
                    edges,
                    mode,
                    operations,
                    null,
                    null,
                    null);
        }

        public Input {
            operations = operations == null ? List.of() : operations;
            if (operations.size() > 32 || operations.stream().anyMatch(item -> item == null)) {
                throw invalid();
            }
            operations = List.copyOf(operations);
            if (values == null
                    || values.size() > 16
                    || values.stream().anyMatch(v -> !integer(v, -1e6, 1e6))) {
                throw invalid();
            }
            values = List.copyOf(values);
            edges = edges == null ? List.of() : edges;
            if (edges.size() > 48 || edges.stream().anyMatch(e -> e == null)) {
                throw invalid();
            }
            edges = List.copyOf(edges);
            for (Double parameter : new Double[] {capacity, target, vertexCount, startVertex}) {
                if (parameter != null && !integer(parameter, -1e6, 1e6)) {
                    throw invalid();
                }
            }
        }

        public void validate(Kind kind) {
            if ((kind == Kind.LOAD_BALANCER ? workload == null : workload != null)
                    || (kind == Kind.KAFKA ? kafka == null : kafka != null)
                    || (kind == Kind.EVENT_LOOP ? program == null : program != null)) {
                throw invalid();
            }
            if (Set.of(Kind.LOAD_BALANCER, Kind.KAFKA, Kind.EVENT_LOOP).contains(kind)
                    && !values.isEmpty()) {
                throw invalid();
            }
            boolean tree = kind == Kind.BTREE || kind == Kind.BPLUS_TREE;
            if (tree ? !values.isEmpty() : !operations.isEmpty()) {
                throw invalid();
            }
            if (tree) {
                var live = new HashSet<Integer>();
                for (Operation operation : operations) {
                    if (operation.action() == Action.INSERT) {
                        live.add(operation.key().intValue());
                    }
                    if (operation.action() == Action.DELETE) {
                        live.remove(operation.key().intValue());
                    }
                    if (live.size() > 16) {
                        throw invalid();
                    }
                }
            }
            boolean graph = Set.of(Kind.BFS, Kind.DFS, Kind.DIJKSTRA).contains(kind);
            boolean bounded =
                    Set.of(Kind.HASH_TABLE, Kind.LRU, Kind.CONSISTENT_HASHING).contains(kind);
            if (bounded ? !integer(capacity, 1, 8) : capacity != null) {
                throw invalid();
            }
            if (graph) {
                if (!integer(vertexCount, 0, 12)
                        || !values.isEmpty()
                        || (vertexCount == 0
                                ? startVertex != null
                                : !integer(startVertex, 0, vertexCount - 1))) {
                    throw invalid();
                }
                var pairs = new HashSet<List<Integer>>();
                for (Edge edge : edges) {
                    if (edge.from().intValue() == edge.to().intValue()
                            || edge.from() >= vertexCount
                            || edge.to() >= vertexCount
                            || !pairs.add(List.of(edge.from().intValue(), edge.to().intValue()))) {
                        throw invalid();
                    }
                }
            } else if (vertexCount != null || startVertex != null || !edges.isEmpty()) {
                throw invalid();
            }
            if (kind == Kind.BINARY_SEARCH) {
                if (target == null) {
                    throw invalid();
                }
                for (int i = 1; i < values.size(); i++) {
                    if (values.get(i) < values.get(i - 1)) {
                        throw invalid();
                    }
                }
            } else if (kind != Kind.HASH_TABLE
                    && kind != Kind.CONSISTENT_HASHING
                    && target != null) {
                throw invalid();
            }
            if (kind == Kind.CONSISTENT_HASHING) {
                if (mode == null
                        || !Set.of("NONE", "ADD", "REMOVE").contains(mode)
                        || mode.equals("ADD") && capacity == 8
                        || mode.equals("REMOVE")
                                && (capacity == 1 || !integer(target, 0, capacity - 1))
                        || !mode.equals("REMOVE") && target != null) {
                    throw invalid();
                }
            } else if (mode != null) {
                throw invalid();
            }
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void rejectUnexpectedField(String field, Object value) {
            throw invalid();
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationEdge")
    public record Edge(
            @io.swagger.v3.oas.annotations.media.Schema(minimum = "0", maximum = "11") Double from,
            @io.swagger.v3.oas.annotations.media.Schema(minimum = "0", maximum = "11") Double to,
            @io.swagger.v3.oas.annotations.media.Schema(
                            minimum = "0",
                            maximum = "1000000",
                            description = "Finite nonnegative weight")
                    Double weight) {
        public Edge {
            if (!integer(from, 0, 11)
                    || !integer(to, 0, 11)
                    || weight == null
                    || !Double.isFinite(weight)
                    || weight < 0
                    || weight > 1e6) {
                throw invalid();
            }
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void rejectUnexpectedField(String field, Object value) {
            throw invalid();
        }
    }

    public enum Action {
        INSERT,
        DELETE,
        SELECT
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualTreeOperation")
    public record Operation(
            Action action,
            @io.swagger.v3.oas.annotations.media.Schema(minimum = "-1000000", maximum = "1000000")
                    Double key) {
        public Operation {
            if (action == null || !integer(key, -1e6, 1e6)) {
                throw invalid();
            }
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void rejectUnexpectedField(String field, Object value) {
            throw invalid();
        }
    }

    static boolean integer(Double value, double low, double high) {
        return value != null
                && Double.isFinite(value)
                && value >= low
                && value <= high
                && value == Math.rint(value);
    }

    private static void required(String value, int limit) {
        if (value == null || value.isBlank()) {
            throw invalid();
        }
        plain(value, limit);
    }

    static void plain(String value, int limit) {
        if (value.length() > limit) {
            throw invalid();
        }
        VisualText.validate(value, limit);
    }

    static VisualExplanationException invalid() {
        return new VisualExplanationException(
                VisualExplanationErrorCode.INVALID_STRUCTURE,
                "Simulation inputs must satisfy the bounded algorithm contract");
    }
}
