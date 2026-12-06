package com.imjanghyeog.knowledgeos.discovery.persistence;

import com.imjanghyeog.knowledgeos.discovery.domain.GraphFilter;

import com.imjanghyeog.knowledgeos.discovery.domain.GalaxyPartition;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.imjanghyeog.knowledgeos.discovery.persistence.PublicKnowledgeGraphQuery.Node;
import com.imjanghyeog.knowledgeos.discovery.persistence.PublicKnowledgeGraphQuery.Edge;
import com.imjanghyeog.knowledgeos.discovery.domain.DiscoveryInputException;
import io.swagger.v3.oas.annotations.media.Schema;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PublicGalaxyQuery {
    private static final String ELIGIBLE =
            """
        SELECT p.document_id,p.slug FROM public_articles p WHERE TRUE
        """;
    private final JdbcClient jdbc;

    public PublicGalaxyQuery(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Sky read(String requested, boolean overview, String section) {
        String normalizedSection = GraphFilter.parse(section, null, null).section();
        String eligible = ELIGIBLE;
        Map<String, Object> params = new java.util.HashMap<>();
        if (normalizedSection != null) {
            eligible += " AND p.article_section=:section";
            params.put("section", normalizedSection);
        }
        if (requested != null
                && (requested.length() > 120 || !requested.matches("[a-z0-9]+(?:-[a-z0-9]+)*"))) {
            throw new DiscoveryInputException("Invalid galaxy selection");
        }
        List<String> slugs =
                jdbc.sql("SELECT slug FROM (" + eligible + ") eligible ORDER BY slug")
                        .params(params)
                        .query(String.class)
                        .list();
        List<Edge> edges =
                jdbc.sql(
                                """
            WITH eligible AS (%s), edges AS (
              SELECT source_document_id,target_document_id,'RELATED' AS kind FROM effective_published_document_relations
              UNION ALL SELECT source_document_id,target_document_id,'PREREQUISITE' AS kind FROM document_prerequisites
            ) SELECT a.slug AS source,b.slug AS target,e.kind FROM edges e
            JOIN eligible a ON a.document_id=e.source_document_id
            JOIN eligible b ON b.document_id=e.target_document_id ORDER BY a.slug,b.slug,e.kind
            """
                                        .formatted(eligible))
                        .params(params)
                        .query(Edge.class)
                        .list();
        var partition =
                GalaxyPartition.divide(
                        slugs,
                        edges.stream()
                                .map(e -> new GalaxyPartition.Connection(e.source(), e.target()))
                                .toList());
        String selected = requested;
        boolean missing =
                requested != null
                        && partition.regions().stream().noneMatch(r -> r.root().equals(requested));
        if (missing || overview || requested == null && partition.regions().size() > 1)
            selected = null;
        else if (selected == null && partition.regions().size() == 1)
            selected = partition.regions().getFirst().root();
        List<String> roots =
                partition.regions().stream().map(GalaxyPartition.Region::root).toList();
        Map<String, String> titles =
                roots.isEmpty()
                        ? Map.of()
                        : jdbc
                                .sql(
                                        "SELECT p.title,p.slug,p.summary FROM public_articles p WHERE p.slug IN (:slugs)")
                                .param("slugs", roots)
                                .query(Node.class)
                                .list()
                                .stream()
                                .collect(Collectors.toMap(Node::slug, Node::title));
        List<Galaxy> galaxies =
                partition.regions().stream()
                        .map(r -> new Galaxy(r.root(), titles.get(r.root()), r.members().size()))
                        .toList();
        final String chosen = selected;
        List<String> members =
                partition.regions().stream()
                        .filter(r -> r.root().equals(chosen))
                        .findFirst()
                        .map(GalaxyPartition.Region::members)
                        .orElse(List.of());
        List<Node> nodes = List.of();
        if (!members.isEmpty()) {
            Map<String, Node> metadata =
                    jdbc
                            .sql(
                                    "SELECT p.title,p.slug,p.summary FROM public_articles p WHERE p.slug IN (:slugs)")
                            .param("slugs", members)
                            .query(Node.class)
                            .list()
                            .stream()
                            .collect(Collectors.toMap(Node::slug, Function.identity()));
            nodes = members.stream().map(metadata::get).toList();
        }
        var memberSet = new java.util.HashSet<>(members);
        Map<String, String> ownership =
                partition.regions().stream()
                        .flatMap(r -> r.members().stream().map(s -> Map.entry(s, r.root())))
                        .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
        List<Crossing> crossings =
                edges.stream()
                        .filter(
                                e ->
                                        memberSet.contains(e.source())
                                                != memberSet.contains(e.target()))
                        .map(
                                e -> {
                                    String local =
                                            memberSet.contains(e.source())
                                                    ? e.source()
                                                    : e.target();
                                    String remote =
                                            e.source().equals(local) ? e.target() : e.source();
                                    return new Crossing(local, ownership.get(remote), e.kind());
                                })
                        .distinct()
                        .toList();
        return new Sky(
                nodes,
                edges.stream()
                        .filter(
                                e ->
                                        memberSet.contains(e.source())
                                                && memberSet.contains(e.target()))
                        .toList(),
                galaxies,
                partition.routes(),
                crossings,
                chosen,
                slugs.size(),
                missing);
    }

    @Schema(name = "PublicGalaxy")
    public record Galaxy(String root, String title, int count) {}

    @Schema(name = "PublicGalaxyCrossing")
    public record Crossing(
            String source, String galaxy, PublicKnowledgeGraphQuery.RelationKind kind) {}

    @Schema(name = "PublicGalaxySky")
    public record Sky(
            List<Node> nodes,
            List<Edge> edges,
            List<Galaxy> galaxies,
            List<GalaxyPartition.Route> routes,
            List<Crossing> crossings,
            String selectedGalaxy,
            long totalElements,
            boolean selectionMissing) {}
}
