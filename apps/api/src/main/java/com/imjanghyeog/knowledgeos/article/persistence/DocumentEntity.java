package com.imjanghyeog.knowledgeos.article.persistence;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.time.Instant;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.domain.DocumentAggregate;
import com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle;
import com.imjanghyeog.knowledgeos.article.domain.DocumentType;
import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

@Entity
@Table(name = "documents")
public class DocumentEntity {

    @Id private UUID id;

    @Column(name = "owner_provider_id", nullable = false, length = 32)
    private String ownerProviderId;

    @Enumerated(EnumType.STRING)
    @Column(name = "document_type", nullable = false, length = 20)
    private DocumentType type;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(length = 120)
    private String slug;

    @Column(length = 1000)
    private String summary;

    @Column(name = "content_markdown", nullable = false, columnDefinition = "text")
    private String contentMarkdown;

    @Enumerated(EnumType.STRING)
    @Column(name = "lifecycle_status", nullable = false, length = 20)
    private DocumentLifecycle lifecycle;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private DocumentVisibility visibility;

    @Enumerated(EnumType.STRING)
    @Column(name = "knowledge_maturity", length = 20)
    private KnowledgeMaturity knowledgeMaturity;

    @Column(name = "current_revision_number", nullable = false)
    private int currentRevisionNumber;

    @Column(name = "published_revision_number")
    private Integer publishedRevisionNumber;

    @Version
    @Column(name = "entity_version", nullable = false)
    private long entityVersion;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "published_at")
    private Instant publishedAt;

    @Column(name = "archived_at")
    private Instant archivedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "article_section", length = 20)
    private ArticleSection articleSection;

    public ArticleSection getArticleSection() {
        return articleSection;
    }

    protected DocumentEntity() {}

    public static DocumentEntity from(DocumentAggregate document) {
        DocumentEntity entity = new DocumentEntity();
        entity.id = document.id();
        entity.ownerProviderId = document.ownerProviderId();
        entity.type = document.type();
        entity.apply(document);
        entity.createdAt = document.createdAt();
        return entity;
    }

    public void apply(DocumentAggregate document) {
        publishedRevisionNumber = document.publishedRevisionNumber();
        title = document.title();
        slug = document.slug();
        summary = document.summary();
        contentMarkdown = document.contentMarkdown();
        lifecycle = document.lifecycle();
        visibility = document.visibility();
        knowledgeMaturity = document.knowledgeMaturity();
        articleSection = document.articleSection();
        currentRevisionNumber = document.currentRevisionNumber();
        updatedAt = document.updatedAt();
        publishedAt = document.publishedAt();
        archivedAt = document.archivedAt();
    }

    public DocumentAggregate toAggregate() {
        return new DocumentAggregate(
                id,
                ownerProviderId,
                type,
                title,
                summary,
                contentMarkdown,
                slug,
                lifecycle,
                visibility,
                knowledgeMaturity,
                currentRevisionNumber,
                createdAt,
                updatedAt,
                publishedAt,
                archivedAt,
                publishedRevisionNumber,
                articleSection);
    }

    public UUID getId() {
        return id;
    }

    public String getOwnerProviderId() {
        return ownerProviderId;
    }

    public DocumentType getType() {
        return type;
    }

    public String getTitle() {
        return title;
    }

    public String getSummary() {
        return summary;
    }

    public String getContentMarkdown() {
        return contentMarkdown;
    }

    public String getSlug() {
        return slug;
    }

    public DocumentLifecycle getLifecycle() {
        return lifecycle;
    }

    public DocumentVisibility getVisibility() {
        return visibility;
    }

    public KnowledgeMaturity getKnowledgeMaturity() {
        return knowledgeMaturity;
    }

    public int getCurrentRevisionNumber() {
        return currentRevisionNumber;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public Instant getPublishedAt() {
        return publishedAt;
    }

    public Instant getArchivedAt() {
        return archivedAt;
    }
}
