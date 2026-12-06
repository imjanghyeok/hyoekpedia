package com.imjanghyeog.knowledgeos.article.application;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.time.Instant;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;

public record PublicDocumentSummary(
        String title,
        String slug,
        String summary,
        KnowledgeMaturity knowledgeMaturity,
        Instant publishedAt,
        Instant updatedAt,
        ArticleSection articleSection) {
    public PublicDocumentSummary(
            String title,
            String slug,
            String summary,
            KnowledgeMaturity knowledgeMaturity,
            Instant publishedAt,
            Instant updatedAt) {
        this(
                title,
                slug,
                summary,
                knowledgeMaturity,
                publishedAt,
                updatedAt,
                ArticleSection.JOURNAL);
    }
}
