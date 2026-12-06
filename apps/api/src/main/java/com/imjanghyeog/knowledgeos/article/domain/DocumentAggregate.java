package com.imjanghyeog.knowledgeos.article.domain;

import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.DOCUMENT_ARCHIVED;
import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.DOCUMENT_TRANSITION_INVALID;
import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.DOCUMENT_VALIDATION_FAILED;
import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.KNOWLEDGE_MATURITY_NOT_ALLOWED;
import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.KNOWLEDGE_MATURITY_REQUIRED;
import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.PUBLICATION_STATE_INVALID;
import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.PUBLICATION_VALIDATION_FAILED;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.ContentException;

public final class DocumentAggregate {

    public static final int TITLE_MAX_LENGTH = 200;
    public static final int SUMMARY_MAX_LENGTH = 1000;
    public static final int BODY_MAX_LENGTH = 200_000;
    public static final int CHANGE_REASON_MAX_LENGTH = 500;
    public static final int SLUG_MAX_LENGTH = 120;

    private final UUID id;
    private final String ownerProviderId;
    private final DocumentType type;
    private final Instant createdAt;
    private String title;
    private String summary;
    private String contentMarkdown;
    private String slug;
    private DocumentLifecycle lifecycle;
    private DocumentVisibility visibility;
    private KnowledgeMaturity knowledgeMaturity;
    private ArticleSection articleSection;
    private int currentRevisionNumber;
    private Instant updatedAt;
    private Instant publishedAt;
    private Instant archivedAt;
    private Integer publishedRevisionNumber;

    public DocumentAggregate(
            UUID id,
            String ownerProviderId,
            DocumentType type,
            String title,
            String summary,
            String contentMarkdown,
            String slug,
            DocumentLifecycle lifecycle,
            DocumentVisibility visibility,
            KnowledgeMaturity knowledgeMaturity,
            int currentRevisionNumber,
            Instant createdAt,
            Instant updatedAt,
            Instant publishedAt,
            Instant archivedAt) {
        this(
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
                lifecycle == DocumentLifecycle.PUBLISHED ? currentRevisionNumber : null,
                type == DocumentType.KNOWLEDGE ? ArticleSection.JOURNAL : null);
    }

    public DocumentAggregate(
            UUID id,
            String ownerProviderId,
            DocumentType type,
            String title,
            String summary,
            String contentMarkdown,
            String slug,
            DocumentLifecycle lifecycle,
            DocumentVisibility visibility,
            KnowledgeMaturity knowledgeMaturity,
            int currentRevisionNumber,
            Instant createdAt,
            Instant updatedAt,
            Instant publishedAt,
            Instant archivedAt,
            Integer publishedRevisionNumber,
            ArticleSection articleSection) {
        this.publishedRevisionNumber = publishedRevisionNumber;
        this.articleSection =
                type == DocumentType.NOTE ? null : Objects.requireNonNull(articleSection);
        this.id = id;
        this.ownerProviderId = ownerProviderId;
        this.type = type;
        this.title = title;
        this.summary = summary;
        this.contentMarkdown = contentMarkdown;
        this.slug = slug;
        this.lifecycle =
                lifecycle == DocumentLifecycle.REVIEW ? DocumentLifecycle.DRAFT : lifecycle;
        this.visibility = visibility;
        this.knowledgeMaturity = knowledgeMaturity;
        this.currentRevisionNumber = currentRevisionNumber;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
        this.publishedAt = publishedAt;
        this.archivedAt = archivedAt;
    }

    public static DocumentAggregate create(
            UUID id,
            String ownerProviderId,
            DocumentType type,
            String title,
            String summary,
            String contentMarkdown,
            KnowledgeMaturity maturity,
            Instant now) {
        if (type == null) {
            throw new ContentException(DOCUMENT_VALIDATION_FAILED, "Document type is required");
        }
        DocumentLifecycle initialLifecycle =
                type == DocumentType.NOTE ? DocumentLifecycle.INBOX : DocumentLifecycle.DRAFT;
        DocumentAggregate document =
                new DocumentAggregate(
                        id,
                        ownerProviderId,
                        type,
                        normalizeTitle(title),
                        normalizeOptional(summary),
                        normalizeBody(contentMarkdown),
                        null,
                        initialLifecycle,
                        DocumentVisibility.PRIVATE,
                        maturity,
                        1,
                        now,
                        now,
                        null,
                        null);
        document.validateContent();
        return document;
    }

    public static DocumentAggregate create(
            UUID id,
            String ownerProviderId,
            DocumentType type,
            String title,
            String summary,
            String contentMarkdown,
            KnowledgeMaturity maturity,
            Instant now,
            ArticleSection section) {
        DocumentAggregate document =
                create(id, ownerProviderId, type, title, summary, contentMarkdown, maturity, now);
        if (section != null) {
            if (type != DocumentType.KNOWLEDGE) {
                throw new ContentException(
                        DOCUMENT_VALIDATION_FAILED,
                        "Article section is only allowed for KNOWLEDGE");
            }
            document.articleSection = section;
        }
        return document;
    }

    public boolean edit(EditValues values, Instant now) {
        requireEditable();
        validateEditableLifecycle(values.lifecycle());
        String nextTitle = normalizeTitle(values.title());
        String nextSummary = normalizeOptional(values.summary());
        String nextBody = normalizeBody(values.contentMarkdown());
        KnowledgeMaturity nextMaturity = values.knowledgeMaturity();

        ArticleSection nextSection =
                values.articleSection() == null ? articleSection : values.articleSection();
        if (type == DocumentType.NOTE && nextSection != null) {
            throw new ContentException(
                    DOCUMENT_VALIDATION_FAILED, "Article section is only allowed for KNOWLEDGE");
        }
        boolean changed =
                !Objects.equals(title, nextTitle)
                        || !Objects.equals(summary, nextSummary)
                        || !Objects.equals(contentMarkdown, nextBody)
                        || lifecycle != values.lifecycle()
                        || knowledgeMaturity != nextMaturity
                        || articleSection != nextSection;
        if (!changed) {
            return false;
        }

        title = nextTitle;
        summary = nextSummary;
        contentMarkdown = nextBody;
        lifecycle = values.lifecycle();
        knowledgeMaturity = nextMaturity;
        articleSection = nextSection;
        validateContent();
        currentRevisionNumber++;
        updatedAt = now;
        return true;
    }

    /** Advance the save version when only article links change. */
    public void classificationChanged(Instant now) {
        requireEditable();
        currentRevisionNumber++;
        updatedAt = now;
    }

    public void validatePublication(String requestedSlug, DocumentVisibility requestedVisibility) {
        requireKnowledgeDocument();
        requireEditable();
        if (lifecycle == DocumentLifecycle.PUBLISHED) {
            throw new ContentException(
                    PUBLICATION_STATE_INVALID, "Save an edit to update an already public article");
        }
        validatePublicContent(requestedSlug, requestedVisibility);
    }

    public void updatePublishedRevision() {
        requireKnowledgeDocument();
        if (lifecycle != DocumentLifecycle.PUBLISHED) {
            throw new ContentException(
                    PUBLICATION_STATE_INVALID,
                    "Only a public article can refresh its published revision");
        }
        validatePublicContent(slug, visibility);
        publishedRevisionNumber = currentRevisionNumber;
    }

    private void validatePublicContent(
            String requestedSlug, DocumentVisibility requestedVisibility) {
        if (title.isBlank() || contentMarkdown.isBlank()) {
            throw new ContentException(
                    PUBLICATION_VALIDATION_FAILED,
                    "Publication requires a non-empty title and Markdown body");
        }
        if (requestedVisibility != DocumentVisibility.PUBLIC) {
            throw new ContentException(
                    PUBLICATION_VALIDATION_FAILED, "Publication visibility must be PUBLIC");
        }
        if (slug != null && !slug.equals(requestedSlug)) {
            throw new ContentException(
                    PUBLICATION_STATE_INVALID,
                    "A document slug cannot change after its first publication");
        }
    }

    public void publish(String requestedSlug, DocumentVisibility requestedVisibility, Instant now) {
        validatePublication(requestedSlug, requestedVisibility);
        slug = requestedSlug;
        visibility = requestedVisibility;
        lifecycle = DocumentLifecycle.PUBLISHED;
        if (publishedAt == null) {
            publishedAt = now;
        }
        updatedAt = now;
        currentRevisionNumber++;
        publishedRevisionNumber = currentRevisionNumber;
    }

    public void unpublish(Instant now) {
        if (lifecycle != DocumentLifecycle.PUBLISHED) {
            throw new ContentException(
                    PUBLICATION_STATE_INVALID, "Only a published document can be unpublished");
        }
        lifecycle = DocumentLifecycle.DRAFT;
        visibility = DocumentVisibility.PRIVATE;
        updatedAt = now;
        currentRevisionNumber++;
    }

    private void requireKnowledgeDocument() {
        if (type != DocumentType.KNOWLEDGE) {
            throw new ContentException(
                    PUBLICATION_STATE_INVALID,
                    "Only knowledge documents participate in publication");
        }
    }

    private void requireEditable() {
        if (lifecycle == DocumentLifecycle.ARCHIVED) {
            throw new ContentException(
                    DOCUMENT_ARCHIVED, "Archived documents must be restored before editing");
        }
    }

    private void validateEditableLifecycle(DocumentLifecycle nextLifecycle) {
        if (nextLifecycle == null) {
            throw new ContentException(
                    DOCUMENT_VALIDATION_FAILED, "Document lifecycle is required");
        }
        if (lifecycle == DocumentLifecycle.PUBLISHED
                && nextLifecycle == DocumentLifecycle.PUBLISHED) {
            return;
        }
        if (nextLifecycle == DocumentLifecycle.PUBLISHED
                || nextLifecycle == DocumentLifecycle.ARCHIVED) {
            throw new ContentException(
                    DOCUMENT_TRANSITION_INVALID,
                    "Publication and archival require their dedicated use cases");
        }
        boolean valid =
                lifecycle == nextLifecycle
                        || lifecycle == DocumentLifecycle.INBOX
                                && nextLifecycle == DocumentLifecycle.DRAFT;
        if (!valid) {
            throw new ContentException(
                    DOCUMENT_TRANSITION_INVALID,
                    "The requested document lifecycle transition is not allowed");
        }
    }

    private void validateContent() {
        if (title.length() > TITLE_MAX_LENGTH
                || summary != null && summary.length() > SUMMARY_MAX_LENGTH
                || contentMarkdown.length() > BODY_MAX_LENGTH) {
            throw new ContentException(
                    DOCUMENT_VALIDATION_FAILED, "Document content exceeds its size limit");
        }
        if (title.isBlank() && contentMarkdown.isBlank()) {
            throw new ContentException(
                    DOCUMENT_VALIDATION_FAILED, "A title or Markdown body is required");
        }
        if (type == DocumentType.KNOWLEDGE && knowledgeMaturity == null) {
            throw new ContentException(
                    KNOWLEDGE_MATURITY_REQUIRED, "Knowledge documents require a maturity value");
        }
        if (type == DocumentType.NOTE && knowledgeMaturity != null) {
            throw new ContentException(
                    KNOWLEDGE_MATURITY_NOT_ALLOWED,
                    "Note documents cannot have a knowledge maturity value");
        }
    }

    private static String normalizeTitle(String value) {
        return value == null ? "" : value.trim();
    }

    private static String normalizeBody(String value) {
        return value == null ? "" : value;
    }

    private static String normalizeOptional(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    public Integer publishedRevisionNumber() {
        return publishedRevisionNumber;
    }

    public UUID id() {
        return id;
    }

    public String ownerProviderId() {
        return ownerProviderId;
    }

    public DocumentType type() {
        return type;
    }

    public String title() {
        return title;
    }

    public String summary() {
        return summary;
    }

    public String contentMarkdown() {
        return contentMarkdown;
    }

    public String slug() {
        return slug;
    }

    public DocumentLifecycle lifecycle() {
        return lifecycle;
    }

    public DocumentVisibility visibility() {
        return visibility;
    }

    public KnowledgeMaturity knowledgeMaturity() {
        return knowledgeMaturity;
    }

    public int currentRevisionNumber() {
        return currentRevisionNumber;
    }

    public Instant createdAt() {
        return createdAt;
    }

    public Instant updatedAt() {
        return updatedAt;
    }

    public Instant publishedAt() {
        return publishedAt;
    }

    public Instant archivedAt() {
        return archivedAt;
    }

    public ArticleSection articleSection() {
        return articleSection;
    }

    public record EditValues(
            String title,
            String summary,
            String contentMarkdown,
            DocumentLifecycle lifecycle,
            KnowledgeMaturity knowledgeMaturity,
            ArticleSection articleSection) {
        public EditValues(
                String title,
                String summary,
                String contentMarkdown,
                DocumentLifecycle lifecycle,
                KnowledgeMaturity knowledgeMaturity) {
            this(title, summary, contentMarkdown, lifecycle, knowledgeMaturity, null);
        }
    }
}
