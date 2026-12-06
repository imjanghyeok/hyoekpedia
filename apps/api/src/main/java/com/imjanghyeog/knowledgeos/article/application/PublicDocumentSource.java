package com.imjanghyeog.knowledgeos.article.application;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.time.Instant;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;

public record PublicDocumentSource(
        UUID documentId,
        String title,
        String slug,
        String summary,
        String contentMarkdown,
        DocumentVisibility visibility,
        KnowledgeMaturity knowledgeMaturity,
        Instant publishedAt,
        Instant updatedAt,
        ArticleSection articleSection) {
    public PublicDocumentSource(
            UUID documentId,
            String title,
            String slug,
            String summary,
            String contentMarkdown,
            DocumentVisibility visibility,
            KnowledgeMaturity knowledgeMaturity,
            Instant publishedAt,
            Instant updatedAt) {
        this(
                documentId,
                title,
                slug,
                summary,
                contentMarkdown,
                visibility,
                knowledgeMaturity,
                publishedAt,
                updatedAt,
                ArticleSection.JOURNAL);
    }
}
