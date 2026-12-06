package com.imjanghyeog.knowledgeos.project.application;

import com.imjanghyeog.knowledgeos.project.domain.ProjectFailure;
import com.imjanghyeog.knowledgeos.project.domain.ProjectShowcase;

import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class ProjectShowcaseService {
    private final JdbcClient jdbc;
    private final ProjectService projects;

    public ProjectShowcaseService(JdbcClient jdbc, ProjectService projects) {
        this.jdbc = jdbc;
        this.projects = projects;
    }

    @Transactional(readOnly = true)
    public ProjectShowcase.Working get(String owner, UUID id) {
        var project = projects.requireOwned(id, owner);
        return new ProjectShowcase.Working(read(id), project.currentRevisionNumber());
    }

    ProjectShowcase.Content read(UUID id) {
        return jdbc.sql("SELECT showcase_json::text FROM projects WHERE id=:id")
                .param("id", id)
                .query((r, n) -> ProjectShowcase.read(r.getString(1)))
                .list()
                .getFirst();
    }

    public ProjectShowcase.Working save(
            String owner, UUID id, ProjectShowcase.Edit edit, String correlation) {
        int current =
                jdbc.sql(
                                "SELECT current_revision_number FROM projects WHERE id=:id AND owner_id=:owner FOR UPDATE")
                        .param("id", id)
                        .param("owner", owner)
                        .query(Integer.class)
                        .optional()
                        .orElseThrow(() -> new ProjectFailure(404, "PROJECT_NOT_FOUND"));
        if (edit == null || edit.expectedRevisionNumber() == null)
            throw new ProjectFailure(400, "PROJECT_REVISION_REQUIRED");
        if (edit.expectedRevisionNumber() != current)
            throw new ProjectFailure(409, "STALE_PROJECT_REVISION");
        if (projects.requireOwned(id, owner).archived())
            throw new ProjectFailure(409, "PROJECT_ARCHIVED");
        String value = ProjectShowcase.write(edit.content());
        jdbc.sql(
                        "UPDATE projects SET showcase_json=CAST(:value AS jsonb),current_revision_number=current_revision_number+1,updated_at=now() WHERE id=:id")
                .param("value", value)
                .param("id", id)
                .update();
        return get(owner, id);
    }
}
