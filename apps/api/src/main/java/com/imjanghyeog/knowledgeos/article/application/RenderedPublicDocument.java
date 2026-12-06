package com.imjanghyeog.knowledgeos.article.application;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.time.Instant;

import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;

public record RenderedPublicDocument(
        String title,
        String slug,
        String summary,
        String renderedHtml,
        String renderingPolicyVersion,
        boolean indexable,
        String commentTerm,
        KnowledgeMaturity knowledgeMaturity,
        Instant publishedAt,
        Instant updatedAt,
        ArticleSection articleSection) {
    public RenderedPublicDocument(
            String title,
            String slug,
            String summary,
            String renderedHtml,
            String renderingPolicyVersion,
            boolean indexable,
            String commentTerm,
            KnowledgeMaturity knowledgeMaturity,
            Instant publishedAt,
            Instant updatedAt) {
        this(
                title,
                slug,
                summary,
                renderedHtml,
                renderingPolicyVersion,
                indexable,
                commentTerm,
                knowledgeMaturity,
                publishedAt,
                updatedAt,
                ArticleSection.JOURNAL);
    }
}
