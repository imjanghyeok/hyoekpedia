package com.imjanghyeog.knowledgeos.article.application;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.time.Instant;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.persistence.DocumentRevisionEntity;
import com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle;
import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;

public record DocumentRevisionView(
        UUID documentId,
        int revisionNumber,
        String title,
        String summary,
        String contentMarkdown,
        String changeReason,
        Instant createdAt) {
    public static DocumentRevisionView from(DocumentRevisionEntity entity) {
        return new DocumentRevisionView(
                entity.getDocumentId(),
                entity.getRevisionNumber(),
                entity.getTitle(),
                entity.getSummary(),
                entity.getContentMarkdown(),
                entity.getChangeReason(),
                entity.getCreatedAt());
    }
}
