package com.imjanghyeog.knowledgeos.project.application;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import io.swagger.v3.oas.annotations.media.Schema;

public final class ProjectModels {

    private ProjectModels() {}

    @Schema(name = "ProjectEdit")
    public record Edit(
            String name,
            String slug,
            String summary,
            String roleDescription,
            LocalDate periodStart,
            LocalDate periodEnd,
            String repositoryUrl,
            String visibility,
            Integer expectedRevisionNumber) {}

    @Schema(name = "WorkspaceProject")
    public record Project(
            UUID id,
            String name,
            String slug,
            String summary,
            String roleDescription,
            LocalDate periodStart,
            LocalDate periodEnd,
            String repositoryUrl,
            String visibility,
            boolean archived,
            int currentRevisionNumber,
            Instant createdAt,
            Instant updatedAt) {}

    @Schema(name = "WorkspaceProjectPage")
    public record Page(
            List<Project> items, int page, int size, long totalElements, long totalPages) {}

    @Schema(name = "ProjectRevisionCommand")
    public record Command(Integer expectedRevisionNumber) {}
}
