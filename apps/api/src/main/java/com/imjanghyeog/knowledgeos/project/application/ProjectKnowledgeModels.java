package com.imjanghyeog.knowledgeos.project.application;

import java.util.List;
import java.util.UUID;

import io.swagger.v3.oas.annotations.media.Schema;

public final class ProjectKnowledgeModels {

    private ProjectKnowledgeModels() {}

    @Schema(name = "ProjectKnowledgeEdit")
    public record Edit(Integer expectedRevisionNumber, List<UUID> documentIds) {}

    @Schema(name = "ProjectKnowledgeDocument")
    public record Document(UUID id, String title, String lifecycle, String visibility) {}

    @Schema(name = "WorkspaceProjectKnowledgeReference")
    public record Reference(UUID documentId, Document document) {}

    @Schema(name = "WorkspaceProjectKnowledge")
    public record Links(ProjectModels.Project project, List<Reference> knowledge) {}
}
