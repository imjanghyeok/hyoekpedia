package com.imjanghyeog.knowledgeos.project.application;

import com.imjanghyeog.knowledgeos.project.domain.ProjectFailure;

import java.util.HashSet;
import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.project.application.ProjectKnowledgeModels.Edit;
import com.imjanghyeog.knowledgeos.project.application.ProjectKnowledgeModels.Links;
import com.imjanghyeog.knowledgeos.project.application.ProjectKnowledgeModels.Reference;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class ProjectKnowledgeService {

    private final JdbcClient jdbc;
    private final ProjectService projects;

    public ProjectKnowledgeService(JdbcClient jdbc, ProjectService projects) {
        this.jdbc = jdbc;
        this.projects = projects;
    }

    @Transactional(readOnly = true)
    public Links get(String owner, UUID project) {
        var owned = projects.requireOwned(project, owner);
        return new Links(
                owned,
                ids(project).stream().map(id -> new Reference(id, document(id, owner))).toList());
    }

    public Links replace(String owner, UUID project, Edit input, String correlation) {
        if (input == null
                || input.expectedRevisionNumber() == null
                || input.expectedRevisionNumber() < 1
                || input.documentIds() == null
                || input.documentIds().size() > 50
                || input.documentIds().stream().anyMatch(java.util.Objects::isNull)
                || new HashSet<>(input.documentIds()).size() != input.documentIds().size()) {
            throw new ProjectFailure(400, "PROJECT_KNOWLEDGE_VALIDATION_FAILED");
        }
        var owned =
                jdbc.sql("SELECT * FROM projects WHERE id=:id AND owner_id=:owner FOR UPDATE")
                        .param("id", project)
                        .param("owner", owner)
                        .query(ProjectModels.Project.class)
                        .optional()
                        .orElseThrow(() -> new ProjectFailure(404, "PROJECT_NOT_FOUND"));
        if (owned.archived()) {
            throw new ProjectFailure(409, "PROJECT_ARCHIVED");
        }
        if (owned.currentRevisionNumber() != input.expectedRevisionNumber()) {
            throw new ProjectFailure(409, "STALE_PROJECT_REVISION");
        }
        if (ids(project).equals(input.documentIds())) {
            return get(owner, project);
        }
        for (UUID id : input.documentIds()) {
            var candidate = document(id, owner);
            if (candidate == null || candidate.lifecycle().equals("ARCHIVED")) {
                throw new ProjectFailure(400, "PROJECT_KNOWLEDGE_UNAVAILABLE");
            }
        }
        for (UUID previous : ids(project)) {
            if (!input.documentIds().contains(previous)) {
                jdbc.sql(
                                "UPDATE published_project_knowledge_links SET revoked=true WHERE project_id=:project AND document_id=:document")
                        .param("project", project)
                        .param("document", previous)
                        .update();
            }
        }
        jdbc.sql("DELETE FROM project_knowledge_links WHERE project_id=:id")
                .param("id", project)
                .update();
        for (int position = 0; position < input.documentIds().size(); position++) {
            jdbc.sql(
                            "INSERT INTO project_knowledge_links(project_id,document_id,position) VALUES(:project,:document,:position)")
                    .param("project", project)
                    .param("document", input.documentIds().get(position))
                    .param("position", position)
                    .update();
        }
        jdbc.sql(
                        "UPDATE projects SET current_revision_number=current_revision_number+1,updated_at=now() WHERE id=:id")
                .param("id", project)
                .update();
        return get(owner, project);
    }

    private ProjectKnowledgeModels.Document document(UUID id, String owner) {
        return jdbc.sql(
                        "SELECT id,title,lifecycle_status AS lifecycle,visibility FROM documents WHERE id=:id AND owner_provider_id=:owner AND document_type='KNOWLEDGE'")
                .param("id", id)
                .param("owner", owner)
                .query(ProjectKnowledgeModels.Document.class)
                .optional()
                .orElse(null);
    }

    private List<UUID> ids(UUID project) {
        return jdbc.sql(
                        "SELECT document_id FROM project_knowledge_links WHERE project_id=:project ORDER BY position")
                .param("project", project)
                .query(UUID.class)
                .list();
    }
}
