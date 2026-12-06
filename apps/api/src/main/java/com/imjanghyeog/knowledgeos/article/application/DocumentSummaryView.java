package com.imjanghyeog.knowledgeos.article.application;

import java.time.Instant;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.persistence.DocumentSummaryProjection;
import com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle;
import com.imjanghyeog.knowledgeos.article.domain.DocumentType;
import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;

public record DocumentSummaryView(
        UUID id,
        DocumentType type,
        String title,
        String summary,
        DocumentLifecycle lifecycle,
        DocumentVisibility visibility,
        KnowledgeMaturity knowledgeMaturity,
        int currentRevisionNumber,
        Instant updatedAt,
        Instant archivedAt) {

    public static DocumentSummaryView from(DocumentSummaryProjection projection) {
        return new DocumentSummaryView(
                projection.getId(),
                projection.getType(),
                projection.getTitle(),
                projection.getSummary(),
                projection.getLifecycle() == DocumentLifecycle.REVIEW
                        ? DocumentLifecycle.DRAFT
                        : projection.getLifecycle(),
                projection.getVisibility(),
                projection.getKnowledgeMaturity(),
                projection.getCurrentRevisionNumber(),
                projection.getUpdatedAt(),
                projection.getArchivedAt());
    }
}
