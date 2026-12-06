package com.imjanghyeog.knowledgeos.project.persistence;

import java.util.Optional;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.project.application.PublicProjectModels.Reference;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ProjectPublicReferenceQuery {

    public record Eligible(int revision, Reference view) {}

    private final JdbcClient jdbc;

    public ProjectPublicReferenceQuery(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<Eligible> find(UUID id) {
        return jdbc.sql(
                        """
                SELECT s.published_revision_number,s.title,s.slug
                FROM public_articles s WHERE s.document_id=:id
                """)
                .param("id", id)
                .query(
                        (r, n) ->
                                new Eligible(
                                        r.getInt("published_revision_number"),
                                        new Reference(
                                                "KNOWLEDGE",
                                                r.getString("title"),
                                                "/knowledge/" + r.getString("slug"))))
                .optional();
    }
}
