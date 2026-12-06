package com.imjanghyeog.knowledgeos.article.persistence;

import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.DocumentTag;
import com.imjanghyeog.knowledgeos.article.domain.TagName;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class DocumentTagRepository {
    private final JdbcClient jdbc;

    public DocumentTagRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<DocumentTag> working(UUID documentId) {
        return jdbc.sql(
                        """
                SELECT t.normalized_name, t.display_name FROM document_tags dt
                JOIN tags t ON t.normalized_name=dt.normalized_name
                WHERE dt.document_id=:id ORDER BY t.normalized_name
                """)
                .param("id", documentId)
                .query(DocumentTag.class)
                .list();
    }

    /** Caller holds the source document lock and supplies globally sorted, unique names. */
    public void replaceWorking(UUID documentId, List<TagName> names) {
        for (TagName name : names) {
            jdbc.sql(
                            "INSERT INTO tags(normalized_name,display_name) VALUES(:key,:display) "
                                    + "ON CONFLICT(normalized_name) DO NOTHING")
                    .param("key", name.normalizedName())
                    .param("display", name.displayName())
                    .update();
        }
        jdbc.sql("DELETE FROM document_tags WHERE document_id=:id")
                .param("id", documentId)
                .update();
        for (TagName name : names) {
            jdbc.sql("INSERT INTO document_tags(document_id,normalized_name) VALUES(:id,:key)")
                    .param("id", documentId)
                    .param("key", name.normalizedName())
                    .update();
        }
    }

    public List<DocumentTag> ownerCatalogue(String actorId) {
        return jdbc.sql(
                        """
                SELECT DISTINCT t.normalized_name,t.display_name FROM tags t
                JOIN document_tags dt ON dt.normalized_name=t.normalized_name
                JOIN documents d ON d.id=dt.document_id
                WHERE d.owner_provider_id=:owner AND d.lifecycle_status<>'ARCHIVED'
                ORDER BY t.normalized_name
                """)
                .param("owner", actorId)
                .query(DocumentTag.class)
                .list();
    }

    public List<DocumentTag> publicCatalogue() {
        return jdbc.sql(
                        """
                SELECT DISTINCT t.normalized_name,t.display_name FROM tags t
                JOIN document_tags pt ON pt.normalized_name=t.normalized_name
                JOIN public_articles s ON s.document_id=pt.document_id
                ORDER BY t.normalized_name
                """)
                .query(DocumentTag.class)
                .list();
    }

    /** An eligible tagless document produces one null-tag row, unlike a hidden or missing document. */
    public java.util.Optional<List<DocumentTag>> publicDocumentTags(String slug) {
        List<PublishedTagRow> rows =
                jdbc.sql(
                                """
                SELECT s.document_id,t.normalized_name,t.display_name
                FROM public_articles s
                LEFT JOIN document_tags pt ON pt.document_id=s.document_id
                LEFT JOIN tags t ON t.normalized_name=pt.normalized_name
                WHERE s.slug=:slug
                ORDER BY t.normalized_name
                """)
                        .param("slug", slug)
                        .query(PublishedTagRow.class)
                        .list();
        if (rows.isEmpty()) {
            return java.util.Optional.empty();
        }
        return java.util.Optional.of(
                rows.stream()
                        .filter(row -> row.normalizedName() != null)
                        .map(row -> new DocumentTag(row.normalizedName(), row.displayName()))
                        .toList());
    }

    private record PublishedTagRow(UUID documentId, String normalizedName, String displayName) {}
}
