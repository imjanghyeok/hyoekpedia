package com.imjanghyeog.knowledgeos.article.persistence;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.time.Instant;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

/** Read-only mapping of the public article eligibility view. */
@Entity
@Immutable
@Table(name = "public_articles")
public class PublicArticleRow {
    @Id
    @Column(name = "document_id")
    private UUID id;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false, length = 120)
    private String slug;

    @Column(length = 1000)
    private String summary;

    @Column(name = "content_markdown", nullable = false, columnDefinition = "text")
    private String contentMarkdown;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private DocumentVisibility visibility;

    @Enumerated(EnumType.STRING)
    @Column(name = "knowledge_maturity", nullable = false, length = 20)
    private KnowledgeMaturity knowledgeMaturity;

    @Column(name = "published_at", nullable = false)
    private Instant publishedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "article_section", nullable = false, length = 20)
    private ArticleSection articleSection;

    protected PublicArticleRow() {}
}
