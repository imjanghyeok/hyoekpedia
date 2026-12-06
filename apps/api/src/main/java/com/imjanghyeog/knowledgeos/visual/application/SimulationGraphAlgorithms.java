package com.imjanghyeog.knowledgeos.visual.application;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;

import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Cell;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Frame;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Link;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Outcome;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Shape;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace.Tone;

/** Directed graph algorithms with fixed neighbor and tie ordering. */
final class SimulationGraphAlgorithms {
    private SimulationGraphAlgorithms() {}

    static SimulationTrace calculate(
            VisualSimulation.Kind kind, VisualSimulation.Input input, int width, int height) {
        return kind == VisualSimulation.Kind.DIJKSTRA
                ? dijkstra(input, width, height)
                : traverse(kind, input, width, height);
    }

    private static List<VisualSimulation.Edge> neighbors(VisualSimulation.Input input, int vertex) {
        return input.edges().stream()
                .filter(edge -> edge.from().intValue() == vertex)
                .sorted(java.util.Comparator.comparingDouble(VisualSimulation.Edge::to))
                .toList();
    }

    private static SimulationTrace traverse(
            VisualSimulation.Kind kind, VisualSimulation.Input input, int width, int height) {
        int n = input.vertexCount().intValue();
        boolean bfs = kind == VisualSimulation.Kind.BFS;
        var frames = new ArrayList<Frame>();
        boolean[] visited = new boolean[n];
        double[] distance = new double[n];
        Arrays.fill(distance, Double.POSITIVE_INFINITY);
        var order = new ArrayList<Double>();
        var frontier = new ArrayDeque<Integer>();
        if (n > 0) {
            frontier.add(input.startVertex().intValue());
            distance[input.startVertex().intValue()] = 0;
        }
        graphFrame(
                frames,
                input,
                width,
                height,
                visited,
                bfs ? distance : null,
                -1,
                -1,
                -1,
                "시작",
                kind == VisualSimulation.Kind.BFS
                        ? "큐의 앞에서 꺼내 너비 우선 탐색합니다."
                        : "스택의 마지막에서 꺼내 깊이 우선 탐색합니다.",
                0);
        boolean[] queued = new boolean[n];
        if (n > 0) {
            queued[input.startVertex().intValue()] = true;
        }
        while (!frontier.isEmpty()) {
            int current = bfs ? frontier.removeFirst() : frontier.removeLast();
            if (visited[current]) {
                continue;
            }
            visited[current] = true;
            order.add((double) current);
            graphFrame(
                    frames,
                    input,
                    width,
                    height,
                    visited,
                    bfs ? distance : null,
                    current,
                    -1,
                    -1,
                    "방문",
                    "정점 "
                            + current
                            + "를 방문했습니다. 방문 순서: "
                            + order.stream().map(v -> Integer.toString(v.intValue())).toList(),
                    1);
            var edges = neighbors(input, current);
            for (int offset = 0; offset < edges.size(); offset++) {
                var edge = edges.get(bfs ? offset : edges.size() - 1 - offset);
                int next = edge.to().intValue();
                if (visited[next] || bfs && queued[next]) {
                    continue;
                }
                if (!Double.isFinite(distance[next]) || bfs) {
                    distance[next] = distance[current] + 1;
                }
                queued[next] = true;
                frontier.addLast(next);
                graphFrame(
                        frames,
                        input,
                        width,
                        height,
                        visited,
                        bfs ? distance : null,
                        next,
                        current,
                        next,
                        "후보 추가",
                        "정점 "
                                + next
                                + "를 "
                                + (bfs ? "큐" : "스택")
                                + "에 넣습니다. "
                                + (bfs ? "처음 발견한 거리는 최단 간선 수입니다." : "방문 전 중복 후보가 있어도 한 번만 방문합니다."),
                        2);
            }
        }
        graphFrame(
                frames,
                input,
                width,
                height,
                visited,
                bfs ? distance : null,
                -1,
                -1,
                -1,
                "완료",
                "시작 정점에서 도달 가능한 정점만 방문했습니다.",
                3);
        var metrics = new LinkedHashMap<String, Double>();
        for (int i = 0; i < n; i++) {
            if (bfs && Double.isFinite(distance[i])) {
                metrics.put("distance:" + i, distance[i]);
            }
        }
        return SimulationEngine.result(
                kind,
                input,
                "simulation-v1 · directed graph, 시작점에서 탐색. 이웃 정점 번호 오름차순. "
                        + (bfs
                                ? "발견 시 큐에 한 번 넣으며 거리=간선 수, 입력 가중치는 사용하지 않습니다."
                                : "스택은 역순 이웃을 넣고 꺼낼 때 방문, 도달 거리/최단 경로를 주장하지 않습니다."),
                List.of(
                        "frontier = [start]",
                        "remove and visit an unseen vertex",
                        "add unseen neighbors",
                        "return reachable visit order"),
                frames,
                new Outcome(order, metrics, List.of(), null));
    }

    private static SimulationTrace dijkstra(VisualSimulation.Input input, int width, int height) {
        int n = input.vertexCount().intValue();
        boolean[] visited = new boolean[n];
        double[] distance = new double[n];
        Arrays.fill(distance, Double.POSITIVE_INFINITY);
        if (n > 0) {
            distance[input.startVertex().intValue()] = 0;
        }
        var frames = new ArrayList<Frame>();
        var order = new ArrayList<Double>();
        graphFrame(
                frames,
                input,
                width,
                height,
                visited,
                distance,
                -1,
                -1,
                -1,
                "시작",
                "시작점 거리는 0, 나머지는 아직 도달하지 않았습니다.",
                0);
        for (int count = 0; count < n; count++) {
            int current = -1;
            for (int i = 0; i < n; i++) {
                if (!visited[i]
                        && Double.isFinite(distance[i])
                        && (current < 0 || distance[i] < distance[current])) {
                    current = i;
                }
            }
            if (current < 0) {
                break;
            }
            visited[current] = true;
            order.add((double) current);
            graphFrame(
                    frames,
                    input,
                    width,
                    height,
                    visited,
                    distance,
                    current,
                    -1,
                    -1,
                    "거리 확정",
                    "미방문 정점 중 거리가 가장 작은 " + current + "를 선택했습니다. 동점은 작은 정점 번호입니다.",
                    1);
            for (var edge : neighbors(input, current)) {
                int next = edge.to().intValue();
                double candidate = distance[current] + edge.weight();
                if (!visited[next] && candidate < distance[next]) {
                    distance[next] = candidate;
                    graphFrame(
                            frames,
                            input,
                            width,
                            height,
                            visited,
                            distance,
                            next,
                            current,
                            next,
                            "거리 갱신",
                            current
                                    + " → "
                                    + next
                                    + "의 가중치 "
                                    + edge.weight()
                                    + "를 더해 거리를 "
                                    + candidate
                                    + "로 줄였습니다.",
                            2);
                }
            }
        }
        graphFrame(
                frames,
                input,
                width,
                height,
                visited,
                distance,
                -1,
                -1,
                -1,
                "완료",
                "도달 가능한 정점의 최단 거리를 구했습니다. ∞는 도달하지 못한 정점입니다.",
                3);
        var metrics = new LinkedHashMap<String, Double>();
        for (int i = 0; i < n; i++) {
            if (Double.isFinite(distance[i])) {
                metrics.put("distance:" + i, distance[i]);
            }
        }
        return SimulationEngine.result(
                VisualSimulation.Kind.DIJKSTRA,
                input,
                "simulation-v1 · 비음수 directed graph의 Dijkstra. 정점 선형 선택 O(V²+E), 동점은 작은 번호, 같은 거리 후보는 기존 값을 유지합니다. ∞를 JSON 수치로 보내지 않습니다.",
                List.of(
                        "distance[start] = 0; others unreachable",
                        "choose smallest unvisited finite distance",
                        "relax nonnegative outgoing edges",
                        "return reachable distances"),
                frames,
                new Outcome(order, metrics, List.of(), null));
    }

    private record Point(double x, double y) {}

    private static void graphFrame(
            List<Frame> frames,
            VisualSimulation.Input input,
            int width,
            int height,
            boolean[] visited,
            double[] distance,
            int active,
            int from,
            int to,
            String action,
            String explanation,
            int codeLine) {
        int n = visited.length;
        var points = new ArrayList<Point>();
        double radius = Math.min(width - 140, height - 220) / 2.0;
        double cx = width / 2.0, cy = (height + 60) / 2.0;
        for (int i = 0; i < n; i++) {
            double angle = -Math.PI / 2 + i * 2 * Math.PI / n;
            points.add(new Point(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)));
        }
        var links = new ArrayList<Link>();
        for (var edge : input.edges()) {
            var p = points.get(edge.from().intValue());
            var q = points.get(edge.to().intValue());
            double dx = q.x - p.x, dy = q.y - p.y, length = Math.hypot(dx, dy);
            links.add(
                    new Link(
                            p.x + dx / length * 26,
                            p.y + dy / length * 26,
                            q.x - dx / length * 26,
                            q.y - dy / length * 26,
                            Double.toString(edge.weight()),
                            edge.from() == from && edge.to() == to));
        }
        var cells = new ArrayList<Cell>();
        for (int i = 0; i < n; i++) {
            var p = points.get(i);
            String detail =
                    distance == null
                            ? (visited[i] ? "방문" : "")
                            : Double.isFinite(distance[i])
                                    ? "d=" + Double.toString(distance[i])
                                    : "∞";
            cells.add(
                    new Cell(
                            "vertex-" + i,
                            Integer.toString(i),
                            detail,
                            i,
                            p.x - 22,
                            p.y - 22,
                            44,
                            44,
                            Shape.NODE,
                            i == active ? Tone.ACTIVE : visited[i] ? Tone.DONE : Tone.DEFAULT));
        }
        frames.add(new Frame(action, explanation, codeLine, cells, links));
    }
}
