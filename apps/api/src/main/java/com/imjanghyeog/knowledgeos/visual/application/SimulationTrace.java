package com.imjanghyeog.knowledgeos.visual.application;

import java.util.List;
import java.util.Map;

import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;

/** Reviewed teaching state; cell keys are algorithm ordinals, never project identities. */
@io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationTrace")
public record SimulationTrace(
        String version,
        VisualSimulation.Kind kind,
        String assumptions,
        List<String> pseudocode,
        VisualSimulation.Input input,
        List<Frame> frames,
        Outcome outcome) {
    public enum Shape {
        CARD,
        BAR,
        NODE
    }

    public enum Tone {
        DEFAULT,
        ACTIVE,
        DONE,
        OUTSIDE,
        MISS
    }

    public SimulationTrace {
        pseudocode = List.copyOf(pseudocode);
        frames = List.copyOf(frames);
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationFrame")
    public record Frame(
            String action,
            String explanation,
            int codeLine,
            List<Cell> cells,
            List<Link> links,
            TreeState tree) {
        public Frame(
                String action,
                String explanation,
                int codeLine,
                List<Cell> cells,
                List<Link> links) {
            this(action, explanation, codeLine, cells, links, null);
        }

        public Frame {
            cells = List.copyOf(cells);
            links = List.copyOf(links);
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationTreeState")
    public record TreeState(int root, List<TreeNode> nodes) {
        public TreeState {
            nodes = List.copyOf(nodes);
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationTreeNode")
    public record TreeNode(int ordinal, List<Integer> keys, List<Integer> children, Integer next) {
        public TreeNode {
            keys = List.copyOf(keys);
            children = List.copyOf(children);
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationCell")
    public record Cell(
            String key,
            String label,
            String detail,
            double value,
            double x,
            double y,
            double width,
            double height,
            Shape shape,
            Tone tone) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationLink")
    public record Link(double x1, double y1, double x2, double y2, String label, boolean active) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "VisualSimulationOutcome")
    public record Outcome(
            List<Double> values,
            Map<String, Double> metrics,
            List<Integer> assignments,
            Integer foundIndex) {
        public Outcome {
            values = List.copyOf(values);
            metrics = java.util.Collections.unmodifiableMap(new java.util.TreeMap<>(metrics));
            assignments = List.copyOf(assignments);
        }
    }
}
