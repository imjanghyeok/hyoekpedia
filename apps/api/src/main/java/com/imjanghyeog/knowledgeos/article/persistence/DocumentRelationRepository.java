package com.imjanghyeog.knowledgeos.article.persistence;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.DocumentPage;
import com.imjanghyeog.knowledgeos.article.application.RelatedDocument;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;
import com.imjanghyeog.knowledgeos.article.application.PublicDocumentSummary;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class DocumentRelationRepository {
    private final JdbcClient jdbc;

    public DocumentRelationRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<RelatedDocument> working(UUID sourceId) {
        return jdbc.sql(
                        """
                SELECT d.id,d.title,d.slug,d.lifecycle_status AS lifecycle,d.visibility
                FROM effective_working_document_relations r JOIN documents d ON d.id=r.target_document_id
                WHERE r.source_document_id=:id ORDER BY r.position
                """)
                .param("id", sourceId)
                .query(RelatedDocument.class)
                .list();
    }

    public boolean areOwnedCandidates(String ownerId, List<UUID> targetIds) {
        return targetIds.isEmpty()
                || jdbc.sql(
                                        """
                SELECT count(*) FROM documents WHERE id IN (:ids) AND owner_provider_id=:owner
                  AND document_type='KNOWLEDGE' AND slug IS NOT NULL
                """)
                                .param("ids", targetIds)
                                .param("owner", ownerId)
                                .query(Long.class)
                                .single()
                        == targetIds.size();
    }

    public DocumentPage<RelatedDocument> candidates(
            String ownerId, UUID sourceId, String query, int page, int size) {
        String pattern = "%" + query.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        String where =
                """
                 FROM documents WHERE owner_provider_id=:owner AND id<>:source
                   AND document_type='KNOWLEDGE' AND slug IS NOT NULL
                   AND lower(title) LIKE lower(:pattern) ESCAPE '!'
                """;
        var count =
                jdbc.sql("SELECT count(*)" + where)
                        .param("owner", ownerId)
                        .param("source", sourceId)
                        .param("pattern", pattern)
                        .query(Long.class)
                        .single();
        List<RelatedDocument> items =
                jdbc.sql(
                                "SELECT id,title,slug,lifecycle_status AS lifecycle,visibility"
                                        + where
                                        + " ORDER BY title,id LIMIT :size OFFSET :offset")
                        .param("owner", ownerId)
                        .param("source", sourceId)
                        .param("pattern", pattern)
                        .param("size", size)
                        .param("offset", (long) page * size)
                        .query(RelatedDocument.class)
                        .list();
        return new DocumentPage<>(items, page, size, count, (int) ((count + size - 1) / size));
    }

    public void replaceWorking(UUID sourceId, List<UUID> targets) {
        List<UUID> removed =
                jdbc.sql(
                                "SELECT target_document_id FROM document_relations WHERE source_document_id=:id UNION SELECT target_document_id FROM automatic_document_connections WHERE source_document_id=:id AND scope='WORKING'")
                        .param("id", sourceId)
                        .query(UUID.class)
                        .list();
        for (UUID target : removed) {
            if (!targets.contains(target))
                jdbc.sql(
                                "INSERT INTO document_connection_suppressions(source_document_id,scope,target_document_id) VALUES(:id,'WORKING',:target) ON CONFLICT DO NOTHING")
                        .param("id", sourceId)
                        .param("target", target)
                        .update();
        }
        for (UUID target : targets)
            jdbc.sql(
                            "DELETE FROM document_connection_suppressions WHERE source_document_id=:id AND scope='WORKING' AND target_document_id=:target")
                    .param("id", sourceId)
                    .param("target", target)
                    .update();
        jdbc.sql("DELETE FROM document_relations WHERE source_document_id=:id")
                .param("id", sourceId)
                .update();
        for (int position = 0; position < targets.size(); position++) {
            jdbc.sql(
                            "INSERT INTO document_relations(source_document_id,target_document_id,position) VALUES(:source,:target,:position)")
                    .param("source", sourceId)
                    .param("target", targets.get(position))
                    .param("position", position)
                    .update();
        }
    }

    public Optional<List<PublicDocumentSummary>> publicRelated(String slug) {
        // LEFT JOIN preserves an eligible source with no eligible targets; hidden sources produce
        // zero rows.
        List<PublicRelationRow> rows =
                jdbc.sql(
                                """
                SELECT target.document_id,target.title,target.slug,target.summary,target.knowledge_maturity,
                       target.published_at,target.updated_at,target.article_section
                FROM public_articles source
                LEFT JOIN effective_published_document_relations r ON r.source_document_id=source.document_id
                LEFT JOIN public_articles target ON target.document_id=r.target_document_id
                WHERE source.slug=:slug
                ORDER BY r.position
                """)
                        .param("slug", slug)
                        .query(
                                (rs, index) -> {
                                    if (rs.getObject("document_id") == null) {
                                        return new PublicRelationRow(null);
                                    }
                                    return new PublicRelationRow(
                                            new PublicDocumentSummary(
                                                    rs.getString("title"),
                                                    rs.getString("slug"),
                                                    rs.getString("summary"),
                                                    KnowledgeMaturity.valueOf(
                                                            rs.getString("knowledge_maturity")),
                                                    rs.getTimestamp("published_at").toInstant(),
                                                    rs.getTimestamp("updated_at").toInstant(),
                                                    ArticleSection.valueOf(
                                                            rs.getString("article_section"))));
                                })
                        .list();
        return rows.isEmpty()
                ? Optional.empty()
                : Optional.of(
                        rows.stream()
                                .map(PublicRelationRow::document)
                                .filter(java.util.Objects::nonNull)
                                .toList());
    }

    private record PublicRelationRow(PublicDocumentSummary document) {}
}
