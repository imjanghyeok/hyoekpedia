package com.imjanghyeog.knowledgeos.article.persistence;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.RelatedDocument;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;
import com.imjanghyeog.knowledgeos.article.application.PublicDocumentSummary;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class DocumentPrerequisiteRepository {
    private final JdbcClient jdbc;

    public DocumentPrerequisiteRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Must precede any document row lock, including publication, to keep one consistent lock order. */
    public void lockOwner(String owner) {
        jdbc.sql("SELECT pg_advisory_xact_lock(hashtextextended(:owner,71017))")
                .param("owner", owner)
                .query((rs, index) -> 0)
                .single();
    }

    public List<RelatedDocument> working(UUID dependent) {
        return jdbc.sql(
                        """
                SELECT d.id,d.title,d.slug,d.lifecycle_status AS lifecycle,d.visibility
                FROM document_prerequisites r JOIN documents d ON d.id=r.source_document_id
                WHERE r.target_document_id=:id ORDER BY r.position
                """)
                .param("id", dependent)
                .query(RelatedDocument.class)
                .list();
    }

    public void replace(UUID dependent, List<UUID> prerequisites) {
        jdbc.sql("DELETE FROM document_prerequisites WHERE target_document_id=:id")
                .param("id", dependent)
                .update();
        for (int position = 0; position < prerequisites.size(); position++) {
            jdbc.sql(
                            "INSERT INTO document_prerequisites(source_document_id,target_document_id,position) VALUES(:source,:target,:position)")
                    .param("source", prerequisites.get(position))
                    .param("target", dependent)
                    .param("position", position)
                    .update();
        }
    }

    public boolean hasCycle(String owner) {
        return jdbc.sql(
                        """
                WITH RECURSIVE edges AS (
                  SELECT r.source_document_id AS source,r.target_document_id AS target FROM document_prerequisites r
                  JOIN documents d ON d.id=r.target_document_id WHERE d.owner_provider_id=:owner
                ), reach(source,target) AS (
                  SELECT source,target FROM edges
                  UNION
                  SELECT reach.source,e.target FROM reach JOIN edges e ON e.source=reach.target
                ) SELECT EXISTS(SELECT 1 FROM reach WHERE source=target)
                """)
                .param("owner", owner)
                .query(Boolean.class)
                .single();
    }

    public Optional<List<PublicDocumentSummary>> publicPrerequisites(String slug) {
        return publicRows(
                """
                SELECT target.document_id,target.title,target.slug,target.summary,target.knowledge_maturity,target.published_at,target.updated_at,target.article_section
                FROM public_articles current
                LEFT JOIN document_prerequisites r ON r.target_document_id=current.document_id
                LEFT JOIN public_articles target ON target.document_id=r.source_document_id
                WHERE current.slug=:slug
                ORDER BY r.position
                """,
                slug);
    }

    public Optional<List<PublicDocumentSummary>> backlinks(String slug, boolean prerequisite) {
        String relation =
                prerequisite ? "document_prerequisites" : "effective_published_document_relations";
        String current = prerequisite ? "source_document_id" : "target_document_id";
        String linked = prerequisite ? "target_document_id" : "source_document_id";
        return publicRows(
                """
                SELECT target.document_id,target.title,target.slug,target.summary,target.knowledge_maturity,target.published_at,target.updated_at,target.article_section
                FROM public_articles current LEFT JOIN %s r ON r.%s=current.document_id
                LEFT JOIN public_articles target ON target.document_id=r.%s
                WHERE current.slug=:slug ORDER BY target.published_at DESC,target.document_id DESC
                """
                        .formatted(relation, current, linked),
                slug);
    }

    private Optional<List<PublicDocumentSummary>> publicRows(String sql, String slug) {
        List<Optional<PublicDocumentSummary>> rows =
                jdbc.sql(sql)
                        .param("slug", slug)
                        .query(
                                (rs, index) -> {
                                    if (rs.getObject("document_id") == null) {
                                        return Optional.<PublicDocumentSummary>empty();
                                    }
                                    return Optional.of(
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
                : Optional.of(rows.stream().flatMap(Optional::stream).toList());
    }
}
