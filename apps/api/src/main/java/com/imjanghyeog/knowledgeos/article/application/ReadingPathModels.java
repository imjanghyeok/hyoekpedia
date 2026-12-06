package com.imjanghyeog.knowledgeos.article.application;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class ReadingPathModels {
    private ReadingPathModels() {}

    @Schema(name = "ReadingPathEdit")
    public record Edit(
            String title,
            String introduction,
            String audience,
            List<UUID> documentIds,
            Integer expectedRevisionNumber) {}

    @Schema(name = "ReadingPathCommand")
    public record Command(Integer expectedRevisionNumber, String slug) {}

    @Schema(name = "ReadingPathStep")
    public record Step(
            UUID id,
            String title,
            String slug,
            String lifecycle,
            String visibility,
            boolean publicEligible) {}

    @Schema(name = "ReadingPathWorkspacePath")
    public record WorkspacePath(
            UUID id,
            String title,
            String introduction,
            String audience,
            String slug,
            int currentRevisionNumber,
            Integer publishedRevisionNumber,
            boolean published,
            boolean archived,
            List<Step> steps,
            List<Step> publishedSteps,
            boolean publicEligible,
            Instant updatedAt) {}

    @Schema(name = "ReadingPathPublicStep")
    public record PublicStep(int position, String title, String slug, String summary) {}

    @Schema(name = "ReadingPathPublicPath")
    public record PublicPath(
            String slug,
            String title,
            String introduction,
            String audience,
            List<PublicStep> steps,
            Instant publishedAt,
            Instant updatedAt) {}

    public record Page<T>(List<T> items, int page, int size, long totalElements, long totalPages) {}

    public static <T> Page<T> page(List<T> items, int page, int size, long count) {
        return new Page<>(items, page, size, count, (count + size - 1) / size);
    }
}
