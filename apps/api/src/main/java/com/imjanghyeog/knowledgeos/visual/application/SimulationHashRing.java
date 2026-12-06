package com.imjanghyeog.knowledgeos.visual.application;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Cell;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Frame;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Link;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Outcome;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Shape;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Tone;

/** Stable virtual points: adding/removing a server never rehashes the other servers. */
final class SimulationHashRing {
    private static final double RING_SIZE = 4294967296.0;

    private SimulationHashRing() {}

    private record VirtualNode(long hash, int server, int replica) {}

    private record Point(double x, double y) {}

    static SimulationTrace calculate(VisualSimulation.Input input, int width, int height) {
        int count = input.capacity().intValue();
        var servers = new ArrayList<Integer>();
        for (int i = 0; i < count; i++) {
            servers.add(i);
        }
        var frames = new ArrayList<Frame>();
        var before = ring(servers);
        List<Integer> original = assignments(before, input.values());
        frame(
                frames,
                before,
                width,
                height,
                null,
                null,
                "원래 링",
                "서버마다 고정된 virtual node 3개를 둡니다. 키 위치에서 시계 방향의 첫 virtual node가 담당합니다.",
                0);
        for (double key : input.values()) {
            var node = owner(before, hash("key:" + (int) key));
            frame(
                    frames,
                    before,
                    width,
                    height,
                    key,
                    node,
                    "키 배정",
                    "키 " + (int) key + "는 서버 " + node.server() + "로 갑니다. 끝을 넘으면 링 처음으로 돌아옵니다.",
                    1);
        }
        if (input.mode().equals("ADD")) {
            servers.add(count);
        } else if (input.mode().equals("REMOVE")) {
            servers.remove(Integer.valueOf(input.target().intValue()));
        }
        var after = ring(servers);
        List<Integer> assigned = assignments(after, input.values());
        int moved = 0;
        if (!input.mode().equals("NONE")) {
            frame(
                    frames,
                    after,
                    width,
                    height,
                    null,
                    null,
                    "서버 변경",
                    input.mode().equals("ADD")
                            ? "서버 " + count + "의 virtual node만 추가했습니다. 기존 서버의 위치는 유지합니다."
                            : "서버 "
                                    + input.target().intValue()
                                    + "의 virtual node만 제거했습니다. 다른 위치는 유지합니다.",
                    2);
            for (int i = 0; i < input.values().size(); i++) {
                double key = input.values().get(i);
                boolean changed = !original.get(i).equals(assigned.get(i));
                if (changed) {
                    moved++;
                }
                frame(
                        frames,
                        after,
                        width,
                        height,
                        key,
                        owner(after, hash("key:" + (int) key)),
                        changed ? "재배정" : "유지",
                        "키 " + (int) key + ": 서버 " + original.get(i) + " → " + assigned.get(i),
                        3);
            }
        }
        frame(
                frames,
                after,
                width,
                height,
                null,
                null,
                "완료",
                input.values().size() + "개 키 중 " + moved + "개의 담당 서버가 바뀌었습니다.",
                4);
        return SimulationEngine.result(
                VisualSimulation.Kind.CONSISTENT_HASHING,
                input,
                "simulation-v1 · SHA-256 UTF-8 앞 32비트 unsigned ring, 서버당 virtual node 3개. 충돌은 서버 번호·복제 번호 순서로 정합니다. 균등 분포/실제 제품 partitioner를 보증하지 않습니다.",
                List.of(
                        "hash stable virtual nodes",
                        "assign key to clockwise successor",
                        "add/remove only changed server's points",
                        "reassign keys on the resulting ring",
                        "count changed owners"),
                frames,
                new Outcome(
                        input.values(),
                        Map.of("moved", (double) moved, "servers", (double) servers.size()),
                        assigned,
                        null));
    }

    private static List<VirtualNode> ring(List<Integer> servers) {
        var nodes = new ArrayList<VirtualNode>();
        for (int server : servers) {
            for (int replica = 0; replica < 3; replica++) {
                nodes.add(
                        new VirtualNode(hash("server:" + server + ":" + replica), server, replica));
            }
        }
        nodes.sort(
                Comparator.comparingLong(VirtualNode::hash)
                        .thenComparingInt(VirtualNode::server)
                        .thenComparingInt(VirtualNode::replica));
        return nodes;
    }

    private static VirtualNode owner(List<VirtualNode> ring, long hash) {
        return ring.stream()
                .filter(node -> node.hash() >= hash)
                .findFirst()
                .orElse(ring.getFirst());
    }

    private static List<Integer> assignments(List<VirtualNode> ring, List<Double> values) {
        return values.stream()
                .map(key -> owner(ring, hash("key:" + key.intValue())).server())
                .toList();
    }

    private static long hash(String text) {
        try {
            byte[] digest =
                    MessageDigest.getInstance("SHA-256")
                            .digest(text.getBytes(StandardCharsets.UTF_8));
            return ((long) (digest[0] & 255) << 24)
                    | ((long) (digest[1] & 255) << 16)
                    | ((long) (digest[2] & 255) << 8)
                    | (digest[3] & 255L);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(
                    "Required Java SHA-256 provider is unavailable", exception);
        }
    }

    private static Point point(long hash, double radius, double cx, double cy) {
        double angle = -Math.PI / 2 + hash / RING_SIZE * 2 * Math.PI;
        return new Point(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle));
    }

    private static void frame(
            List<Frame> frames,
            List<VirtualNode> ring,
            int width,
            int height,
            Double key,
            VirtualNode active,
            String action,
            String explanation,
            int codeLine) {
        double cx = width / 2.0,
                cy = (height + 60) / 2.0,
                radius = Math.min(width - 180, height - 260) / 2.0;
        var cells = new ArrayList<Cell>();
        var links = new ArrayList<Link>();
        for (int i = 0; i < 48; i++) {
            double a = i * 2 * Math.PI / 48, b = (i + 1) * 2 * Math.PI / 48;
            links.add(
                    new Link(
                            cx + radius * Math.cos(a),
                            cy + radius * Math.sin(a),
                            cx + radius * Math.cos(b),
                            cy + radius * Math.sin(b),
                            "",
                            false));
        }
        for (var node : ring) {
            var p = point(node.hash(), radius, cx, cy);
            cells.add(
                    new Cell(
                            "server-" + node.server() + "-replica-" + node.replica(),
                            "",
                            "서버 " + node.server() + " · 복제 " + node.replica(),
                            node.server(),
                            p.x - 5,
                            p.y - 5,
                            10,
                            10,
                            Shape.NODE,
                            node.equals(active) ? Tone.ACTIVE : Tone.DEFAULT));
        }
        for (int server : ring.stream().map(VirtualNode::server).distinct().sorted().toList()) {
            cells.add(
                    new Cell(
                            "server-legend-" + server,
                            "S" + server,
                            "",
                            server,
                            24 + server * 84,
                            height - 54,
                            72,
                            30,
                            Shape.CARD,
                            Tone.DEFAULT));
        }
        if (key != null) {
            var p = point(hash("key:" + key.intValue()), radius + 26, cx, cy);
            var q = point(active.hash(), radius, cx, cy);
            cells.add(
                    new Cell(
                            "active-key",
                            "",
                            "키 " + key.intValue(),
                            key,
                            p.x - 6,
                            p.y - 6,
                            12,
                            12,
                            Shape.NODE,
                            Tone.MISS));
            cells.add(
                    new Cell(
                            "key-label",
                            Integer.toString(key.intValue()),
                            "서버 " + active.server(),
                            key,
                            cx - 64,
                            cy - 34,
                            128,
                            68,
                            Shape.CARD,
                            Tone.ACTIVE));
            links.add(new Link(p.x, p.y, q.x, q.y, "", true));
        }
        frames.add(new Frame(action, explanation, codeLine, cells, links));
    }
}
