package com.imjanghyeog.knowledgeos.visual.persistence;

import java.time.Instant;

import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectLifecycle;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectVisibility;

public interface VisualProjectRevisionSummaryProjection {

    int getRevisionNumber();

    int getSchemaVersion();

    VisualProjectLifecycle getLifecycleSnapshot();

    VisualProjectVisibility getVisibilitySnapshot();

    String getChangeReason();

    String getCreatedBy();

    Instant getCreatedAt();
}
