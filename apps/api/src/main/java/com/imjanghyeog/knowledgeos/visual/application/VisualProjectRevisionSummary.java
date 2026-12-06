package com.imjanghyeog.knowledgeos.visual.application;

import java.time.Instant;

import com.imjanghyeog.knowledgeos.visual.persistence.VisualProjectRevisionSummaryProjection;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectLifecycle;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectVisibility;

public record VisualProjectRevisionSummary(
        int revisionNumber,
        int schemaVersion,
        VisualProjectLifecycle lifecycleSnapshot,
        VisualProjectVisibility visibilitySnapshot,
        String changeReason,
        String createdBy,
        Instant createdAt) {

    public static VisualProjectRevisionSummary from(
            VisualProjectRevisionSummaryProjection projection) {
        return new VisualProjectRevisionSummary(
                projection.getRevisionNumber(),
                projection.getSchemaVersion(),
                projection.getLifecycleSnapshot(),
                projection.getVisibilitySnapshot(),
                projection.getChangeReason(),
                projection.getCreatedBy(),
                projection.getCreatedAt());
    }
}
