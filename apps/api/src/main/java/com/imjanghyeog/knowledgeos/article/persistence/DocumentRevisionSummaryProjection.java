package com.imjanghyeog.knowledgeos.article.persistence;

import java.time.Instant;

import com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle;
import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;

public interface DocumentRevisionSummaryProjection {

    int getRevisionNumber();

    String getTitle();

    String getChangeReason();

    Instant getCreatedAt();
}
