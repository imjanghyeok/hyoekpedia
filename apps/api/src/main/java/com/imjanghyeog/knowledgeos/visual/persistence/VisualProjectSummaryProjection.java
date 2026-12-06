package com.imjanghyeog.knowledgeos.visual.persistence;

import java.time.Instant;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectLifecycle;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectVisibility;

public interface VisualProjectSummaryProjection {

    UUID getId();

    int getSchemaVersion();

    VisualProjectLifecycle getLifecycle();

    VisualProjectVisibility getVisibility();

    int getCurrentRevisionNumber();

    Instant getCreatedAt();

    Instant getUpdatedAt();
}
