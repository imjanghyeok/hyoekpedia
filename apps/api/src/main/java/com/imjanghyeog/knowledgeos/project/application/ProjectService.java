package com.imjanghyeog.knowledgeos.project.application;

import com.imjanghyeog.knowledgeos.project.domain.ProjectFailure;

import java.util.Set;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.project.application.ProjectModels.Edit;
import com.imjanghyeog.knowledgeos.project.application.ProjectModels.Page;
import com.imjanghyeog.knowledgeos.project.application.ProjectModels.Project;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class ProjectService {

    private final JdbcClient jdbc;

    public ProjectService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Project create(String owner, Edit raw, String correlation) {
        Edit input = normalize(raw);
        UUID id = UUID.randomUUID();
        bind(
                        jdbc.sql(
                                """
                INSERT INTO projects(id,owner_id,name,slug,summary,role_description,period_start,period_end,
                    repository_url,visibility,current_revision_number,created_at,updated_at)
                VALUES(:id,:owner,:name,:slug,:summary,:role,:start,:end,:repository,:visibility,1,now(),now())
                """),
                        input)
                .param("id", id)
                .param("owner", owner)
                .update();
        return get(owner, id);
    }

    @Transactional(readOnly = true)
    public Project get(String owner, UUID id) {
        return owned(owner, id, false);
    }

    @Transactional(readOnly = true)
    public Page list(String owner, int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            invalid();
        }
        long count =
                jdbc.sql("SELECT count(*) FROM projects WHERE owner_id=:owner")
                        .param("owner", owner)
                        .query(Long.class)
                        .single();
        var items =
                jdbc.sql(
                                "SELECT * FROM projects WHERE owner_id=:owner ORDER BY updated_at DESC,id LIMIT :size OFFSET :offset")
                        .param("owner", owner)
                        .param("size", size)
                        .param("offset", (long) page * size)
                        .query(Project.class)
                        .list();
        return new Page(items, page, size, count, (count + size - 1) / size);
    }

    public Project update(String owner, UUID id, Edit raw, String correlation) {
        Edit input = normalize(raw);
        Project old = owned(owner, id, true);
        editable(old, input.expectedRevisionNumber());
        if (!old.slug().equals(input.slug())) {
            throw new ProjectFailure(409, "PROJECT_SLUG_IMMUTABLE");
        }
        if (old.name().equals(input.name())
                && old.summary().equals(input.summary())
                && old.roleDescription().equals(input.roleDescription())
                && java.util.Objects.equals(old.periodStart(), input.periodStart())
                && java.util.Objects.equals(old.periodEnd(), input.periodEnd())
                && java.util.Objects.equals(old.repositoryUrl(), input.repositoryUrl())
                && old.visibility().equals(input.visibility())) {
            return old;
        }
        bind(
                        jdbc.sql(
                                """
                UPDATE projects SET name=:name,summary=:summary,role_description=:role,period_start=:start,period_end=:end,
                    repository_url=:repository,visibility=:visibility,current_revision_number=current_revision_number+1,updated_at=now()
                WHERE id=:id AND slug=:slug
                """),
                        input)
                .param("id", id)
                .update();
        if (input.visibility().equals("PRIVATE")) {
            jdbc.sql("UPDATE published_projects SET active=false WHERE project_id=:id")
                    .param("id", id)
                    .update();
        }
        return get(owner, id);
    }

    public Project archive(String owner, UUID id, Integer expected, String correlation) {
        Project old = owned(owner, id, true);
        editable(old, expected);
        jdbc.sql(
                        "UPDATE projects SET archived=true,current_revision_number=current_revision_number+1,updated_at=now() WHERE id=:id")
                .param("id", id)
                .update();
        jdbc.sql("UPDATE published_projects SET active=false WHERE project_id=:id")
                .param("id", id)
                .update();
        return get(owner, id);
    }

    public Project requireOwned(UUID id, String owner) {
        return get(owner, id);
    }

    private Project owned(String owner, UUID id, boolean lock) {
        return jdbc.sql(
                        "SELECT * FROM projects WHERE id=:id AND owner_id=:owner"
                                + (lock ? " FOR UPDATE" : ""))
                .param("id", id)
                .param("owner", owner)
                .query(Project.class)
                .optional()
                .orElseThrow(() -> new ProjectFailure(404, "PROJECT_NOT_FOUND"));
    }

    private JdbcClient.StatementSpec bind(JdbcClient.StatementSpec sql, Edit input) {
        return sql.param("name", input.name())
                .param("slug", input.slug())
                .param("summary", input.summary())
                .param("role", input.roleDescription())
                .param("start", input.periodStart(), java.sql.Types.DATE)
                .param("end", input.periodEnd(), java.sql.Types.DATE)
                .param("repository", input.repositoryUrl())
                .param("visibility", input.visibility());
    }

    static Edit normalize(Edit raw) {
        if (raw == null) {
            invalid();
        }
        String name = text(raw.name(), 200, true);
        String slug = text(raw.slug(), 120, true);
        String summary = text(raw.summary(), 2000, false);
        String role = text(raw.roleDescription(), 2000, true);
        String url = text(raw.repositoryUrl(), 2048, false);
        if (!slug.matches("[a-z0-9]+(?:-[a-z0-9]+)*")) {
            invalid();
        }
        if (!url.isEmpty()
                && !url.matches(
                        "https://github\\.com/[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})/[A-Za-z0-9_.-]+")) {
            invalid();
        }
        if (!url.isEmpty() && (url.endsWith("/.") || url.endsWith("/.."))) {
            invalid();
        }
        if (raw.periodEnd() != null
                && (raw.periodStart() == null || raw.periodEnd().isBefore(raw.periodStart()))) {
            invalid();
        }
        String visibility = raw.visibility() == null ? "PRIVATE" : raw.visibility();
        if (!Set.of("PRIVATE", "PUBLIC").contains(visibility)) {
            invalid();
        }
        return new Edit(
                name,
                slug,
                summary,
                role,
                raw.periodStart(),
                raw.periodEnd(),
                url.isEmpty() ? null : url,
                visibility,
                raw.expectedRevisionNumber());
    }

    private static String text(String input, int max, boolean required) {
        String value = input == null ? "" : input.strip();
        if (value.length() > max || value.indexOf(0) >= 0 || (required && value.isEmpty())) {
            invalid();
        }
        return value;
    }

    private static void editable(Project old, Integer expected) {
        if (expected == null || expected < 1) {
            invalid();
        }
        if (expected != old.currentRevisionNumber()) {
            throw new ProjectFailure(409, "STALE_PROJECT_REVISION");
        }
        if (old.archived()) {
            throw new ProjectFailure(409, "PROJECT_ARCHIVED");
        }
    }

    private static void invalid() {
        throw new ProjectFailure(400, "PROJECT_VALIDATION_FAILED");
    }
}
