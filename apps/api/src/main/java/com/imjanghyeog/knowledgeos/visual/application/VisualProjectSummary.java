package com.imjanghyeog.knowledgeos.visual.application;

import java.time.Instant;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.visual.persistence.VisualProjectSummaryProjection;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectLifecycle;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectVisibility;

public record VisualProjectSummary(
        UUID id,
        int schemaVersion,
        VisualProjectLifecycle lifecycle,
        VisualProjectVisibility visibility,
        int currentRevisionNumber,
        Instant createdAt,
        Instant updatedAt) {

    public static VisualProjectSummary from(VisualProjectSummaryProjection projection) {
        return new VisualProjectSummary(
                projection.getId(),
                projection.getSchemaVersion(),
                projection.getLifecycle(),
                projection.getVisibility(),
                projection.getCurrentRevisionNumber(),
                projection.getCreatedAt(),
                projection.getUpdatedAt());
    }
}
