package com.imjanghyeog.knowledgeos.visual.application;

import java.time.Instant;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.visual.persistence.VisualProjectJsonCodec;
import com.imjanghyeog.knowledgeos.visual.persistence.VisualProjectRevisionEntity;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationProject;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectLifecycle;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectVisibility;

public record VisualProjectRevisionView(
        UUID projectId,
        int revisionNumber,
        int schemaVersion,
        VisualProjectLifecycle lifecycleSnapshot,
        VisualProjectVisibility visibilitySnapshot,
        String changeReason,
        String createdBy,
        Instant createdAt,
        VisualExplanationProject project) {

    public static VisualProjectRevisionView from(
            VisualProjectRevisionEntity entity, VisualProjectJsonCodec codec) {
        return new VisualProjectRevisionView(
                entity.getProjectId(),
                entity.getRevisionNumber(),
                entity.getSchemaVersion(),
                entity.getLifecycleSnapshot(),
                entity.getVisibilitySnapshot(),
                entity.getChangeReason(),
                entity.getCreatedBy(),
                entity.getCreatedAt(),
                codec.decode(entity.getProjectJson()));
    }
}
