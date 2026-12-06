package com.imjanghyeog.knowledgeos.visual.domain;

import java.util.ArrayDeque;
import java.util.HashSet;
import java.util.List;

/** A typed ordered forest, so every teaching task executes once and cannot run arbitrary code. */
@io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationProgram")
public record SimulationProgram(
        @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 16) List<Task> tasks) {
    public SimulationProgram {
        if (tasks == null || tasks.size() > 16 || tasks.stream().anyMatch(task -> task == null)) {
            throw VisualSimulation.invalid();
        }
        tasks = List.copyOf(tasks);
        int[] parents = new int[tasks.size()];
        for (int i = 0; i < tasks.size(); i++) {
            var unique = new HashSet<Integer>();
            for (Double child : tasks.get(i).children()) {
                int index = child.intValue();
                if (index >= tasks.size()
                        || index == i
                        || !unique.add(index)
                        || ++parents[index] > 1) {
                    throw VisualSimulation.invalid();
                }
            }
        }
        var roots = new ArrayDeque<Integer>();
        for (int i = 0; i < parents.length; i++) {
            if (parents[i] == 0) {
                roots.add(i);
            }
        }
        int visited = 0;
        while (!roots.isEmpty()) {
            int index = roots.removeFirst();
            visited++;
            for (Double child : tasks.get(index).children()) {
                if (--parents[child.intValue()] == 0) {
                    roots.add(child.intValue());
                }
            }
        }
        if (visited != tasks.size()) {
            throw VisualSimulation.invalid();
        }
    }

    public enum Kind {
        SYNC,
        MICROTASK,
        TIMER
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationTask")
    public record Task(
            Kind kind,
            String label,
            @io.swagger.v3.oas.annotations.media.Schema(minimum = "0", maximum = "60000")
                    Double delayMillis,
            @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 16) List<Double> children) {
        public Task {
            if (kind == null
                    || label == null
                    || label.isBlank()
                    || label.codePoints()
                            .anyMatch(
                                    point ->
                                            point < 32
                                                    || point == 127
                                                    || point == '<'
                                                    || point == '>')
                    || (kind == Kind.TIMER
                            ? !VisualSimulation.integer(delayMillis, 0, 60000)
                            : delayMillis != null)) {
                throw VisualSimulation.invalid();
            }
            VisualSimulation.plain(label, 12);
            children = children == null ? List.of() : children;
            if (children.size() > 16
                    || children.stream()
                            .anyMatch(index -> !VisualSimulation.integer(index, 0, 15))) {
                throw VisualSimulation.invalid();
            }
            children = List.copyOf(children);
        }

        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void rejectUnexpectedField(String field, Object value) {
            throw VisualSimulation.invalid();
        }
    }

    @com.fasterxml.jackson.annotation.JsonAnySetter
    public void rejectUnexpectedField(String field, Object value) {
        throw VisualSimulation.invalid();
    }
}
