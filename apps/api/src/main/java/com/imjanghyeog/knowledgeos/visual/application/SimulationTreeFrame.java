package com.imjanghyeog.knowledgeos.visual.application;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;

import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Cell;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Frame;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Link;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Shape;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Tone;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.TreeNode;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.TreeState;

/** Draw actual tree structure with bounded leaf slots, preserving computation node ordinals. */
final class SimulationTreeFrame {
    private SimulationTreeFrame() {}

    private record Position(double x, double y, double height) {}

    private record Span(int first, int last) {}

    static Frame render(
            TreeState state,
            int width,
            int height,
            int active,
            String action,
            String explanation,
            int codeLine) {
        var nodes = new HashMap<Integer, TreeNode>();
        state.nodes().forEach(node -> nodes.put(node.ordinal(), node));
        var depth = new HashMap<Integer, Integer>();
        var spans = new HashMap<Integer, Span>();
        int leaves = layout(state.root(), 0, 0, nodes, depth, spans);
        int levels = depth.values().stream().mapToInt(Integer::intValue).max().orElse(0);
        var positions = new HashMap<Integer, Position>();
        double slot = (width - 48.0) / Math.max(1, leaves);
        double row = Math.min(120, (height - 220.0) / Math.max(1, levels));
        for (var node : state.nodes()) {
            Span span = spans.get(node.ordinal());
            positions.put(
                    node.ordinal(),
                    new Position(
                            24 + (span.first + span.last + 1) * slot / 2,
                            104 + depth.get(node.ordinal()) * row,
                            Math.max(1, node.keys().size()) * 22 + 24));
        }
        var cells = new ArrayList<Cell>();
        var links = new ArrayList<Link>();
        double cardWidth = Math.min(110, slot - 6);
        double chainY =
                state.nodes().stream()
                                .filter(node -> node.children().isEmpty())
                                .mapToDouble(
                                        node ->
                                                positions.get(node.ordinal()).y
                                                        + positions.get(node.ordinal()).height)
                                .max()
                                .orElse(0)
                        + 12;
        for (var node : state.nodes()) {
            Position p = positions.get(node.ordinal());
            cells.add(
                    new Cell(
                            "tree-node-" + node.ordinal(),
                            "",
                            node.children().isEmpty() ? "리프" : "분기",
                            node.ordinal(),
                            p.x - cardWidth / 2,
                            p.y,
                            cardWidth,
                            p.height,
                            Shape.CARD,
                            Tone.OUTSIDE));
            for (int i = 0; i < node.keys().size(); i++) {
                int key = node.keys().get(i);
                cells.add(
                        new Cell(
                                "tree-key-" + node.ordinal() + "-" + key,
                                Integer.toString(key),
                                "",
                                key,
                                p.x - cardWidth / 2 + 3,
                                p.y + 3 + i * 22,
                                cardWidth - 6,
                                20,
                                Shape.CARD,
                                node.ordinal() == active ? Tone.ACTIVE : Tone.DEFAULT));
            }
            if (node.keys().isEmpty()) {
                cells.add(
                        new Cell(
                                "tree-empty-" + node.ordinal(),
                                "∅",
                                "",
                                0,
                                p.x - cardWidth / 2 + 3,
                                p.y + 3,
                                cardWidth - 6,
                                20,
                                Shape.CARD,
                                Tone.DEFAULT));
            }
            for (int child : node.children()) {
                Position q = positions.get(child);
                links.add(new Link(p.x, p.y + p.height, q.x, q.y, "", node.ordinal() == active));
            }
            if (node.next() != null) {
                Position q = positions.get(node.next());
                links.add(new Link(p.x, chainY, q.x, chainY, "next", false));
            }
        }
        return new Frame(action, explanation, codeLine, cells, links, state);
    }

    private static int layout(
            int ordinal,
            int level,
            int next,
            Map<Integer, TreeNode> nodes,
            Map<Integer, Integer> depth,
            Map<Integer, Span> spans) {
        depth.put(ordinal, level);
        TreeNode node = nodes.get(ordinal);
        int first = next;
        if (node.children().isEmpty()) {
            next++;
        } else {
            for (int child : node.children()) {
                next = layout(child, level + 1, next, nodes, depth, spans);
            }
        }
        spans.put(ordinal, new Span(first, next - 1));
        return next;
    }
}
