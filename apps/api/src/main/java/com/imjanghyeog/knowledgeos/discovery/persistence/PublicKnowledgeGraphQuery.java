package com.imjanghyeog.knowledgeos.discovery.persistence;

import com.imjanghyeog.knowledgeos.discovery.domain.GraphFilter;

import java.util.List;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.Map;

import com.imjanghyeog.knowledgeos.discovery.domain.DiscoveryInputException;
import io.swagger.v3.oas.annotations.media.Schema;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PublicKnowledgeGraphQuery {
    private static final int PAGE_SIZE = 200;
    private static final String ELIGIBLE =
            """
            SELECT p.document_id,p.title,p.slug,p.summary,p.published_at FROM public_articles p WHERE TRUE
            """;
    private final JdbcClient jdbc;

    public PublicKnowledgeGraphQuery(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // All bounded reads share a DB snapshot; no document projection is cached.
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Graph read(int page) {
        return read(page, GraphFilter.parse(null, null, null));
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Graph read(int page, GraphFilter filter) {
        if (page < 0 || page > 1000000) {
            throw new DiscoveryInputException("Invalid graph page");
        }
        String eligible = ELIGIBLE;
        Map<String, Object> params = new HashMap<>();
        if (filter.section() != null) {
            eligible += " AND p.article_section=:section";
            params.put("section", filter.section());
        }
        if (filter.from() != null) {
            eligible += " AND p.published_at>=:fromDate";
            params.put("fromDate", filter.from().atStartOfDay().atOffset(ZoneOffset.UTC));
        }
        if (filter.to() != null) {
            eligible += " AND p.published_at<:untilDate";
            params.put(
                    "untilDate", filter.to().plusDays(1).atStartOfDay().atOffset(ZoneOffset.UTC));
        }
        long total =
                jdbc.sql("SELECT count(*) FROM (" + eligible + ") eligible")
                        .params(params)
                        .query(Long.class)
                        .single();
        int totalPages = (int) ((total + PAGE_SIZE - 1) / PAGE_SIZE);
        List<Area> areas = List.of();
        if (totalPages > 0) {
            int first = Math.max(0, Math.min(page - 3, totalPages - 7));
            Map<String, Object> areaParams = new HashMap<>(params);
            areaParams.put("areaOffset", (long) first * PAGE_SIZE);
            areaParams.put("firstArea", first);
            // Only this seven-area window is projected; titles/bodies are never fetched for
            // previews.
            areas =
                    jdbc.sql(
                                    """
                WITH area_window AS (
                  SELECT published_at,(row_number() OVER(ORDER BY published_at DESC,document_id DESC)-1)/200+:firstArea AS page
                  FROM (SELECT * FROM (%s) eligible ORDER BY published_at DESC,document_id DESC LIMIT 1400 OFFSET :areaOffset) bounded
                ) SELECT page::int,count(*)::int AS count,
                  (min(published_at) AT TIME ZONE 'UTC')::date AS first_published_on,
                  (max(published_at) AT TIME ZONE 'UTC')::date AS last_published_on
                FROM area_window GROUP BY page ORDER BY page
                """
                                            .formatted(eligible))
                            .params(areaParams)
                            .query(Area.class)
                            .list();
        }
        if ((long) page * PAGE_SIZE >= total) {
            return new Graph(List.of(), List.of(), page, PAGE_SIZE, total, totalPages, areas);
        }
        String selected =
                "SELECT * FROM ("
                        + eligible
                        + ") eligible ORDER BY published_at DESC,document_id DESC LIMIT 200 OFFSET :offset";
        List<Node> nodes =
                jdbc.sql(selected)
                        .params(params)
                        .param("offset", (long) page * PAGE_SIZE)
                        .query(Node.class)
                        .list();
        List<Edge> edges =
                jdbc.sql(
                                """
                WITH selected AS (%s), edges AS (
                  SELECT source_document_id,target_document_id,'RELATED' AS kind FROM effective_published_document_relations
                  UNION ALL
                  SELECT source_document_id,target_document_id,'PREREQUISITE' AS kind FROM document_prerequisites
                )
                SELECT a.slug AS source,b.slug AS target,e.kind FROM edges e
                JOIN selected a ON a.document_id=e.source_document_id
                JOIN selected b ON b.document_id=e.target_document_id
                ORDER BY a.slug,b.slug,e.kind
                """
                                        .formatted(selected))
                        .params(params)
                        .param("offset", (long) page * PAGE_SIZE)
                        .query(Edge.class)
                        .list();
        return new Graph(nodes, edges, page, PAGE_SIZE, total, totalPages, areas);
    }

    @Schema(name = "PublicKnowledgeGraphNode")
    public record Node(String title, String slug, String summary) {}

    @Schema(name = "PublicKnowledgeGraphEdge")
    public record Edge(String source, String target, RelationKind kind) {}

    @Schema(name = "PublicKnowledgeGraphRelationKind", enumAsRef = true)
    public enum RelationKind {
        RELATED,
        PREREQUISITE
    }

    @Schema(name = "PublicKnowledgeGraphArea")
    public record Area(
            int page, int count, LocalDate firstPublishedOn, LocalDate lastPublishedOn) {}

    @Schema(name = "PublicKnowledgeGraph")
    public record Graph(
            List<Node> nodes,
            List<Edge> edges,
            int page,
            int size,
            long totalElements,
            int totalPages,
            List<Area> areas) {}
}
