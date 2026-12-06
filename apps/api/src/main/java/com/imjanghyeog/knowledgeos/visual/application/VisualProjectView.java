package com.imjanghyeog.knowledgeos.visual.application;

import java.time.Instant;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.visual.persistence.VisualProjectEntity;
import com.imjanghyeog.knowledgeos.visual.persistence.VisualProjectJsonCodec;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationProject;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectLifecycle;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectVisibility;

public record VisualProjectView(
        UUID id,
        int schemaVersion,
        VisualProjectLifecycle lifecycle,
        VisualProjectVisibility visibility,
        int currentRevisionNumber,
        Instant createdAt,
        Instant updatedAt,
        VisualExplanationProject project) {

    public static VisualProjectView from(VisualProjectEntity entity, VisualProjectJsonCodec codec) {
        return new VisualProjectView(
                entity.getId(),
                entity.getSchemaVersion(),
                entity.getLifecycle(),
                entity.getVisibility(),
                entity.getCurrentRevisionNumber(),
                entity.getCreatedAt(),
                entity.getUpdatedAt(),
                codec.decode(entity.getProjectJson()));
    }
}
