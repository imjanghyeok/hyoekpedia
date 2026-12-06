package com.imjanghyeog.knowledgeos.project.persistence;

import com.imjanghyeog.knowledgeos.project.domain.ProjectFailure;
import com.imjanghyeog.knowledgeos.project.domain.ProjectShowcase;

import com.imjanghyeog.knowledgeos.project.application.PublicProjectModels.Page;
import com.imjanghyeog.knowledgeos.project.application.PublicProjectModels.Project;
import com.imjanghyeog.knowledgeos.project.application.PublicProjectModels.Reference;
import com.imjanghyeog.knowledgeos.project.application.PublicProjectModels.Summary;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class PublicProjectQuery {

    private static final String ELIGIBLE =
            " FROM published_projects p JOIN projects w ON w.id=p.project_id WHERE p.active AND p.owner_attests_public AND p.reviewed_by=w.owner_id AND NOT w.archived AND w.visibility='PUBLIC' ";
    private final JdbcClient jdbc;
    private final ProjectPublicReferenceQuery references;

    public PublicProjectQuery(JdbcClient jdbc, ProjectPublicReferenceQuery references) {
        this.jdbc = jdbc;
        this.references = references;
    }

    public Page list(int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ProjectFailure(400, "PUBLIC_PROJECT_PAGE_INVALID");
        }
        long total = jdbc.sql("SELECT count(*)" + ELIGIBLE).query(Long.class).single();
        var items =
                jdbc.sql(
                                "SELECT p.slug,p.name,p.summary,p.role_description,p.published_at,p.showcase_json"
                                        + ELIGIBLE
                                        + " ORDER BY (p.showcase_json->>'startedYear')::int DESC NULLS LAST, COALESCE((p.showcase_json->>'startedMonth')::int,13) DESC, COALESCE((p.showcase_json->>'sortOrder')::int,0), p.published_at DESC,p.slug LIMIT :size OFFSET :offset")
                        .param("size", size)
                        .param("offset", (long) page * size)
                        .query(
                                (r, n) ->
                                        new Summary(
                                                r.getString("slug"),
                                                r.getString("name"),
                                                r.getString("summary"),
                                                r.getString("role_description"),
                                                r.getTimestamp("published_at").toInstant(),
                                                ProjectShowcase.read(r.getString("showcase_json"))))
                        .list();
        return new Page(items, page, size, total, (total + size - 1) / size);
    }

    public Project get(String slug) {
        return query("p.slug=:slug", slug)
                .orElseThrow(() -> new ProjectFailure(404, "PUBLIC_PROJECT_NOT_FOUND"));
    }

    public Optional<Project> findEligible(UUID id) {
        return query("p.project_id=:id", id);
    }

    private Optional<Project> query(String condition, Object argument) {
        return jdbc.sql("SELECT p.*" + ELIGIBLE + " AND " + condition)
                .param(argument instanceof UUID ? "id" : "slug", argument)
                .query(
                        (r, n) -> {
                            UUID id = r.getObject("project_id", UUID.class);
                            return new Project(
                                    r.getString("slug"),
                                    r.getString("name"),
                                    r.getString("summary"),
                                    r.getString("role_description"),
                                    r.getObject("period_start", java.time.LocalDate.class),
                                    r.getObject("period_end", java.time.LocalDate.class),
                                    r.getString("repository_url"),
                                    knowledge(id),
                                    r.getTimestamp("published_at").toInstant(),
                                    r.getTimestamp("updated_at").toInstant(),
                                    ProjectShowcase.read(r.getString("showcase_json")));
                        })
                .optional();
    }

    public List<Summary> appliedIn(String slug) {
        UUID document =
                jdbc.sql(
                                """
                SELECT document_id FROM public_articles WHERE slug=:slug
                """)
                        .param("slug", slug)
                        .query(UUID.class)
                        .optional()
                        .orElseThrow(() -> new ProjectFailure(404, "PUBLIC_KNOWLEDGE_NOT_FOUND"));
        return jdbc.sql(
                        "SELECT p.slug,p.name,p.summary,p.role_description,p.published_at,p.showcase_json"
                                + ELIGIBLE
                                + """
                    AND EXISTS(SELECT 1 FROM published_project_knowledge_links k
                      JOIN project_knowledge_links working ON working.project_id=k.project_id AND working.document_id=k.document_id
                      WHERE k.project_id=p.project_id AND k.document_id=:document AND NOT k.revoked)
                    ORDER BY p.published_at DESC,p.slug
                    """)
                .param("document", document)
                .query(
                        (r, n) ->
                                new Summary(
                                        r.getString("slug"),
                                        r.getString("name"),
                                        r.getString("summary"),
                                        r.getString("role_description"),
                                        r.getTimestamp("published_at").toInstant(),
                                        ProjectShowcase.read(r.getString("showcase_json"))))
                .list();
    }

    private List<Reference> knowledge(UUID project) {
        return jdbc
                .sql(
                        """
                SELECT k.document_id FROM published_project_knowledge_links k
                JOIN project_knowledge_links w ON w.project_id=k.project_id AND w.document_id=k.document_id
                WHERE k.project_id=:project AND NOT k.revoked ORDER BY k.position
                """)
                .param("project", project)
                .query(
                        (r, n) ->
                                references
                                        .find(r.getObject("document_id", UUID.class))
                                        .map(ProjectPublicReferenceQuery.Eligible::view)
                                        .orElse(null))
                .list()
                .stream()
                .filter(java.util.Objects::nonNull)
                .toList();
    }
}
