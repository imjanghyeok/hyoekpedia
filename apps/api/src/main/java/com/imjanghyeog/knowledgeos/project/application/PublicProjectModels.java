package com.imjanghyeog.knowledgeos.project.application;

import com.imjanghyeog.knowledgeos.project.domain.ProjectShowcase;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

public final class PublicProjectModels {

    private PublicProjectModels() {}

    @Schema(name = "PublicProjectReference")
    public record Reference(String kind, String title, String url) {}

    @Schema(name = "PublicProject")
    public record Project(
            String slug,
            String name,
            String summary,
            String roleDescription,
            LocalDate periodStart,
            LocalDate periodEnd,
            String repositoryUrl,
            List<Reference> knowledge,
            Instant publishedAt,
            Instant updatedAt,
            ProjectShowcase.Content showcase) {}

    @Schema(name = "PublicProjectSummary")
    public record Summary(
            String slug,
            String name,
            String summary,
            String roleDescription,
            Instant publishedAt,
            ProjectShowcase.Content showcase) {}

    @Schema(name = "PublicProjectPage")
    public record Page(
            List<Summary> items, int page, int size, long totalElements, long totalPages) {}

    @Schema(name = "ProjectPublicationPreview")
    public record Preview(
            Project project,
            int expectedRevisionNumber,
            String fingerprint,
            List<String> warnings) {}

    @Schema(name = "ProjectPublishCommand")
    public record Publish(
            Integer expectedRevisionNumber, String fingerprint, boolean ownerAttestsPublic) {}

    @Schema(name = "WorkspaceProjectPublicationState")
    public record State(boolean active, Integer publishedRevisionNumber, Instant publishedAt) {}
}
