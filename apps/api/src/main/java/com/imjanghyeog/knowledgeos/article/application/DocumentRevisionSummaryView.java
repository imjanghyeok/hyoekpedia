package com.imjanghyeog.knowledgeos.article.application;

import java.time.Instant;

import com.imjanghyeog.knowledgeos.article.persistence.DocumentRevisionSummaryProjection;
import com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle;
import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;

public record DocumentRevisionSummaryView(
        int revisionNumber, String title, String changeReason, Instant createdAt) {

    public static DocumentRevisionSummaryView from(DocumentRevisionSummaryProjection revision) {
        return new DocumentRevisionSummaryView(
                revision.getRevisionNumber(),
                revision.getTitle(),
                revision.getChangeReason(),
                revision.getCreatedAt());
    }
}
