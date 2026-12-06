package com.imjanghyeog.knowledgeos.discovery.domain;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/** Read-only spatial regions, never taxonomy or new document relationships. */
public final class GalaxyPartition {
    public static final int MAX_STARS = 250;
    private static final int SOFT_MIN = 150;

    private GalaxyPartition() {}

    public record Connection(String source, String target) {}

    public record Region(String root, List<String> members) {}

    public record Route(String source, String target, int connections) {}

    public record Partition(List<Region> regions, List<Route> routes) {}

    public static Partition divide(List<String> slugs, List<Connection> connections) {
        Map<String, Set<String>> adjacency = new HashMap<>();
        slugs.stream().sorted().forEach(slug -> adjacency.put(slug, new TreeSet<>()));
        for (Connection edge : connections) {
            if (!adjacency.containsKey(edge.source())
                    || !adjacency.containsKey(edge.target())
                    || edge.source().equals(edge.target())) continue;
            adjacency.get(edge.source()).add(edge.target());
            adjacency.get(edge.target()).add(edge.source());
        }
        if (adjacency.isEmpty()) return new Partition(List.of(), List.of());
        if (adjacency.size() <= MAX_STARS) {
            return new Partition(List.of(region(adjacency.keySet(), adjacency)), List.of());
        }
        Set<String> remaining = new TreeSet<>(adjacency.keySet());
        List<Set<String>> groups = new ArrayList<>();
        while (!remaining.isEmpty()) {
            String seed =
                    remaining.stream()
                            .min(
                                    Comparator.<String>comparingInt(s -> -adjacency.get(s).size())
                                            .thenComparing(s -> s))
                            .orElseThrow();
            Set<String> group = new LinkedHashSet<>();
            Set<String> frontier = new TreeSet<>();
            group.add(seed);
            remaining.remove(seed);
            frontier.addAll(adjacency.get(seed));
            frontier.retainAll(remaining);
            boolean detached = frontier.isEmpty();
            while (group.size() < MAX_STARS) {
                // Isolated articles share space without pretending to have a relationship.
                if (frontier.isEmpty() && detached) {
                    remaining.stream()
                            .filter(s -> adjacency.get(s).stream().noneMatch(remaining::contains))
                            .findFirst()
                            .ifPresent(frontier::add);
                }
                if (frontier.isEmpty()) break;
                String next =
                        frontier.stream()
                                .min(
                                        Comparator.<String>comparingDouble(
                                                        s -> -affinity(s, group, adjacency))
                                                .thenComparing(s -> s))
                                .orElseThrow();
                long inside = adjacency.get(next).stream().filter(group::contains).count();
                if (group.size() >= SOFT_MIN
                        && inside > 0
                        && inside * 2 < adjacency.get(next).size()) break;
                group.add(next);
                remaining.remove(next);
                frontier.remove(next);
                for (String neighbor : adjacency.get(next))
                    if (remaining.contains(neighbor)) frontier.add(neighbor);
            }
            groups.add(group);
        }
        // Absorb a small remainder only through real links and without exceeding the render budget.
        for (Set<String> small : groups) {
            if (small.isEmpty() || small.size() >= SOFT_MIN) continue;
            Set<String> best = null;
            int strength = 0;
            for (Set<String> other : groups) {
                if (other == small || other.isEmpty() || other.size() + small.size() > MAX_STARS)
                    continue;
                int between =
                        (int)
                                small.stream()
                                        .flatMap(s -> adjacency.get(s).stream())
                                        .filter(other::contains)
                                        .count();
                if (between > strength) {
                    best = other;
                    strength = between;
                }
            }
            if (best != null) {
                best.addAll(small);
                small.clear();
            }
        }
        // Small disconnected components may share a spatial region without acquiring edges.
        // Otherwise N independent pairs would create N/2 galaxy previews on the overview.
        List<Set<String>> packed = new ArrayList<>();
        List<Set<String>> ordered =
                groups.stream()
                        .filter(g -> !g.isEmpty())
                        .sorted(
                                Comparator.<Set<String>>comparingInt(Set::size)
                                        .reversed()
                                        .thenComparing(
                                                g ->
                                                        g.stream()
                                                                .min(String::compareTo)
                                                                .orElseThrow()))
                        .toList();
        for (Set<String> group : ordered) {
            Set<String> destination =
                    group.size() >= SOFT_MIN
                            ? null
                            : packed.stream()
                                    .filter(
                                            g ->
                                                    g.size() < SOFT_MIN
                                                            && g.size() + group.size() <= MAX_STARS)
                                    .findFirst()
                                    .orElse(null);
            if (destination == null) packed.add(new LinkedHashSet<>(group));
            else destination.addAll(group);
        }
        List<Region> regions =
                packed.stream()
                        .filter(g -> !g.isEmpty())
                        .map(g -> region(g, adjacency))
                        .sorted(Comparator.comparing(Region::root))
                        .toList();
        Map<String, String> owner = new HashMap<>();
        for (Region region : regions)
            for (String slug : region.members()) owner.put(slug, region.root());
        Map<Connection, Integer> strengths = new HashMap<>();
        for (String source : adjacency.keySet())
            for (String target : adjacency.get(source)) {
                if (source.compareTo(target) >= 0 || owner.get(source).equals(owner.get(target)))
                    continue;
                String a = owner.get(source), b = owner.get(target);
                Connection pair = a.compareTo(b) < 0 ? new Connection(a, b) : new Connection(b, a);
                strengths.merge(pair, 1, Integer::sum);
            }
        List<Route> candidates =
                strengths.entrySet().stream()
                        .map(e -> new Route(e.getKey().source(), e.getKey().target(), e.getValue()))
                        .sorted(
                                Comparator.comparingInt(Route::connections)
                                        .reversed()
                                        .thenComparing(Route::source)
                                        .thenComparing(Route::target))
                        .toList();
        Map<String, String> parents = new HashMap<>();
        regions.forEach(r -> parents.put(r.root(), r.root()));
        List<Route> routes = new ArrayList<>();
        for (Route route : candidates) {
            String a = ancestor(parents, route.source()), b = ancestor(parents, route.target());
            if (!a.equals(b)) {
                parents.put(a, b);
                routes.add(route);
            }
        }
        return new Partition(regions, List.copyOf(routes));
    }

    private static double affinity(
            String slug, Set<String> group, Map<String, Set<String>> adjacency) {
        return (double) adjacency.get(slug).stream().filter(group::contains).count()
                / Math.max(1, adjacency.get(slug).size());
    }

    private static Region region(Set<String> members, Map<String, Set<String>> adjacency) {
        String root =
                members.stream()
                        .min(
                                Comparator.<String>comparingLong(
                                                s ->
                                                        -adjacency.get(s).stream()
                                                                .filter(members::contains)
                                                                .count())
                                        .thenComparing(s -> s))
                        .orElseThrow();
        List<String> ordered = new ArrayList<>(members.stream().sorted().toList());
        ordered.remove(root);
        ordered.add(0, root);
        return new Region(root, List.copyOf(ordered));
    }

    private static String ancestor(Map<String, String> parents, String node) {
        String root = node;
        while (!parents.get(root).equals(root)) root = parents.get(root);
        while (!parents.get(node).equals(node)) {
            String next = parents.get(node);
            parents.put(node, root);
            node = next;
        }
        return root;
    }
}
