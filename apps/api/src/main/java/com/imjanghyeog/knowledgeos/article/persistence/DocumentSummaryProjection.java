package com.imjanghyeog.knowledgeos.article.persistence;

import java.time.Instant;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle;
import com.imjanghyeog.knowledgeos.article.domain.DocumentType;
import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;

public interface DocumentSummaryProjection {

    UUID getId();

    DocumentType getType();

    String getTitle();

    String getSummary();

    DocumentLifecycle getLifecycle();

    DocumentVisibility getVisibility();

    KnowledgeMaturity getKnowledgeMaturity();

    int getCurrentRevisionNumber();

    Instant getUpdatedAt();

    Instant getArchivedAt();
}
