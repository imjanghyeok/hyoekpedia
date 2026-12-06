package com.imjanghyeog.knowledgeos.article.application;

import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.DOCUMENT_NOT_FOUND;
import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.DOCUMENT_VALIDATION_FAILED;
import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.PUBLIC_DOCUMENT_NOT_FOUND;
import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.PUBLICATION_VALIDATION_FAILED;
import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.SLUG_ALREADY_EXISTS;
import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.STALE_DOCUMENT_REVISION;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.DocumentAssetService;
import com.imjanghyeog.knowledgeos.article.application.DocumentPrerequisiteService;

import com.imjanghyeog.knowledgeos.article.domain.TagName;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentEntity;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentRevisionEntity;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentRevisionJpaRepository;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.article.application.DocumentPage;
import com.imjanghyeog.knowledgeos.article.domain.DocumentAggregate;
import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;
import com.imjanghyeog.knowledgeos.article.persistence.PublicDocumentQueryRepository;
import com.imjanghyeog.knowledgeos.article.persistence.PublicSearchQueryPlan;
import com.imjanghyeog.knowledgeos.article.persistence.PublicationDocumentCommandRepository;
import com.imjanghyeog.knowledgeos.article.application.SafeMarkdownRenderer.RenderedMarkdown;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PublicationService {

    private static final Sort PUBLIC_ORDER =
            Sort.by(Sort.Order.desc("publishedAt"), Sort.Order.desc("id"));

    private final PublicationDocumentCommandRepository documents;
    private final DocumentRevisionJpaRepository revisions;
    private final PublicDocumentQueryRepository publicDocuments;
    private final PublicSearchQueryPlan searchQueryPlan;
    private final SlugPolicy slugs;
    private final SafeMarkdownRenderer markdown;
    private final Clock clock;
    private final com.imjanghyeog.knowledgeos.article.application.ConnectionAnalysisPort
            connections;
    private final DocumentAssetService assets;
    private final DocumentPrerequisiteService prerequisites;

    @Autowired
    public PublicationService(
            PublicationDocumentCommandRepository documents,
            DocumentRevisionJpaRepository revisions,
            PublicDocumentQueryRepository publicDocuments,
            DocumentAssetService assets,
            DocumentPrerequisiteService prerequisites,
            SlugPolicy slugs,
            SafeMarkdownRenderer markdown,
            com.imjanghyeog.knowledgeos.article.application.ConnectionAnalysisPort connections,
            PublicSearchQueryPlan searchQueryPlan) {
        this(
                documents,
                revisions,
                publicDocuments,
                assets,
                prerequisites,
                slugs,
                markdown,
                connections,
                Clock.systemUTC(),
                searchQueryPlan);
    }

    PublicationService(
            PublicationDocumentCommandRepository documents,
            DocumentRevisionJpaRepository revisions,
            PublicDocumentQueryRepository publicDocuments,
            DocumentAssetService assets,
            DocumentPrerequisiteService prerequisites,
            SlugPolicy slugs,
            SafeMarkdownRenderer markdown,
            com.imjanghyeog.knowledgeos.article.application.ConnectionAnalysisPort connections,
            Clock clock,
            PublicSearchQueryPlan searchQueryPlan) {
        this.documents = documents;
        this.revisions = revisions;
        this.publicDocuments = publicDocuments;
        this.searchQueryPlan = searchQueryPlan;
        this.assets = assets;
        this.prerequisites = prerequisites;
        this.slugs = slugs;
        this.markdown = markdown;
        this.clock = clock;
        this.connections = connections;
    }

    @Transactional
    public DocumentAggregate publish(String actorId, UUID documentId, PublishCommand command) {
        connections.lock(actorId);
        prerequisites.lockPublicationGraph(actorId);
        String slug = slugs.validate(command.slug());
        DocumentEntity entity = ownedEntity(actorId, documentId);
        DocumentAggregate document = entity.toAggregate();
        requireExpectedRevision(document, command.expectedRevisionNumber());
        document.validatePublication(slug, command.visibility());
        requireAvailableSlug(slug, document.id());
        validatePublicMarkdown(document.contentMarkdown());

        assets.lockSource(documentId, actorId);
        Instant now = clock.instant();
        document.publish(slug, command.visibility(), now);
        entity.apply(document);
        flushPublishedDocument();
        prerequisites.validateGraph(actorId);
        revisions.save(
                DocumentRevisionEntity.from(document, normalizeReason(command.changeReason())));
        connections.schedule(actorId);
        return document;
    }

    public void validatePublicMarkdown(String contentMarkdown) {
        markdown.render(contentMarkdown);
    }

    public void lockArticleGraph(String actorId) {
        prerequisites.lockPublicationGraph(actorId);
    }

    @Transactional
    public DocumentAggregate unpublish(
            String actorId, UUID documentId, int expectedRevisionNumber, String changeReason) {
        connections.lock(actorId);
        DocumentEntity entity = ownedEntity(actorId, documentId);
        DocumentAggregate document = entity.toAggregate();
        requireExpectedRevision(document, expectedRevisionNumber);
        Instant now = clock.instant();
        normalizeReason(changeReason);
        document.unpublish(now);
        entity.apply(document);
        documents.flush();
        connections.schedule(actorId);
        return document;
    }

    @Transactional(readOnly = true)
    public RenderedPublicDocument getPublic(String slug) {
        PublicDocumentSource source =
                publicDocuments
                        .findPublishedDirectlyBySlug(slug)
                        .orElseThrow(
                                () ->
                                        new ContentException(
                                                PUBLIC_DOCUMENT_NOT_FOUND,
                                                "Public document was not found"));
        RenderedMarkdown rendered = markdown.render(source.contentMarkdown());
        return new RenderedPublicDocument(
                source.title(),
                source.slug(),
                source.summary(),
                rendered.html(),
                rendered.policyVersion(),
                source.visibility() == DocumentVisibility.PUBLIC,
                source.visibility() == DocumentVisibility.PUBLIC
                        ? KnowledgeCommentIdentity.term(source.documentId())
                        : null,
                source.knowledgeMaturity(),
                source.publishedAt(),
                source.updatedAt(),
                source.articleSection());
    }

    @Transactional(readOnly = true)
    public DocumentPage<PublicDocumentSummary> listPublic(int page, int size) {
        return listPublic(page, size, null);
    }

    @Transactional(readOnly = true)
    public DocumentPage<PublicDocumentSummary> listPublic(int page, int size, String query) {
        return listPublic(page, size, query, null);
    }

    @Transactional(readOnly = true)
    public DocumentPage<PublicDocumentSummary> listPublic(
            int page, int size, String query, String tag) {
        return listPublic(page, size, query, tag, null);
    }

    @Transactional(readOnly = true)
    public DocumentPage<PublicDocumentSummary> listPublic(
            int page, int size, String query, String tag, ArticleSection section) {
        return listPublic(page, size, query, tag, section, PublicDocumentOrder.PUBLISHED);
    }

    @Transactional(readOnly = true)
    public DocumentPage<PublicDocumentSummary> listPublic(
            int page,
            int size,
            String query,
            String tag,
            ArticleSection section,
            PublicDocumentOrder order) {
        String normalizedTag = tag == null ? null : TagName.from(tag).normalizedName();
        String term = query == null ? "" : query.trim();
        if (term.length() > 200 || term.indexOf('\0') >= 0) {
            throw new ContentException(
                    PUBLICATION_VALIDATION_FAILED,
                    "Search term must be at most 200 characters and contain no NUL");
        }
        PageRequest pageable =
                PageRequest.of(
                        page,
                        size,
                        order == PublicDocumentOrder.UPDATED
                                ? Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.asc("slug"))
                                : PUBLIC_ORDER);
        String pattern = "%" + term.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        if (!term.isEmpty() || normalizedTag != null) {
            searchQueryPlan.useCustomPlanForCurrentTransaction();
        }
        Page<PublicDocumentSummary> result =
                section != null
                        ? publicDocuments.searchPublishedSection(
                                pattern, normalizedTag, section, pageable)
                        : term.isEmpty() && normalizedTag == null
                                ? publicDocuments.findPublishedPublic(pageable)
                                : publicDocuments.searchPublishedPublic(
                                        pattern, normalizedTag, pageable);
        return new DocumentPage<>(
                result.getContent(),
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages());
    }

    private DocumentEntity ownedEntity(String actorId, UUID documentId) {
        return documents
                .findByIdAndOwnerProviderId(documentId, actorId)
                .orElseThrow(
                        () -> new ContentException(DOCUMENT_NOT_FOUND, "Document was not found"));
    }

    private void flushPublishedDocument() {
        try {
            documents.flush();
        } catch (DataIntegrityViolationException exception) {
            if (containsConstraint(exception, "uq_documents_slug")) {
                throw new ContentException(
                        SLUG_ALREADY_EXISTS, "The publication slug is already in use");
            }
            throw exception;
        }
    }

    private void requireAvailableSlug(String slug, UUID documentId) {
        if (documents.existsBySlugAndIdNot(slug, documentId)) {
            throw new ContentException(
                    SLUG_ALREADY_EXISTS, "The publication slug is already in use");
        }
    }

    private static void requireExpectedRevision(
            DocumentAggregate document, int expectedRevisionNumber) {
        if (document.currentRevisionNumber() != expectedRevisionNumber) {
            throw new ContentException(
                    STALE_DOCUMENT_REVISION,
                    "The document changed after the requested revision was loaded");
        }
    }

    private static String normalizeReason(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String reason = value.trim();
        if (reason.length() > DocumentAggregate.CHANGE_REASON_MAX_LENGTH) {
            throw new ContentException(
                    DOCUMENT_VALIDATION_FAILED, "Change reason exceeds its size limit");
        }
        return reason;
    }

    private static boolean containsConstraint(Throwable exception, String constraintName) {
        Throwable current = exception;
        while (current != null) {
            if (current.getMessage() != null && current.getMessage().contains(constraintName)) {
                return true;
            }
            current = current.getCause();
        }
        return false;
    }

    public record PublishCommand(
            int expectedRevisionNumber,
            String slug,
            DocumentVisibility visibility,
            String changeReason) {}
}
