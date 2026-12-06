package com.imjanghyeog.knowledgeos.article.application;

import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.DOCUMENT_NOT_FOUND;
import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.DOCUMENT_VALIDATION_FAILED;
import static com.imjanghyeog.knowledgeos.article.application.ContentErrorCode.STALE_DOCUMENT_REVISION;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.DocumentAssetService;
import com.imjanghyeog.knowledgeos.article.application.PublicationService;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathService;

import com.imjanghyeog.knowledgeos.article.persistence.DocumentEntity;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentJpaRepository;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentRevisionEntity;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentRevisionJpaRepository;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentRevisionSummaryProjection;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentSummaryProjection;
import com.imjanghyeog.knowledgeos.article.domain.DocumentAggregate;
import com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle;
import com.imjanghyeog.knowledgeos.article.domain.DocumentType;
import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DocumentWorkspaceService {

    private static final Sort DOCUMENT_ORDER =
            Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id"));
    private static final Sort REVISION_ORDER = Sort.by(Sort.Order.desc("revisionNumber"));

    private final DocumentJpaRepository documents;
    private final DocumentRevisionJpaRepository revisions;
    private final Clock clock;
    private final DocumentAssetService assets;
    private final ConnectionAnalysisPort connections;
    private final PublicationService publication;
    private final ArticleComposition composition;

    public DocumentWorkspaceService(
            DocumentJpaRepository documents,
            DocumentRevisionJpaRepository revisions,
            DocumentAssetService assets,
            ConnectionAnalysisPort connections,
            PublicationService publication,
            ArticleComposition composition) {
        this.composition = composition;
        this.publication = publication;
        this.connections = connections;
        this.assets = assets;
        this.documents = documents;
        this.revisions = revisions;
        this.clock = Clock.systemUTC();
    }

    @Transactional
    public DocumentAggregate create(String actorId, CreateDocument command) {
        if (command.type() != null && command.type() != DocumentType.KNOWLEDGE) {
            throw new ContentException(
                    DOCUMENT_VALIDATION_FAILED, "New documents must be blog posts");
        }
        connections.lock(actorId);
        publication.lockArticleGraph(actorId);
        Instant now = clock.instant();
        DocumentAggregate document =
                DocumentAggregate.create(
                        UUID.randomUUID(),
                        actorId,
                        DocumentType.KNOWLEDGE,
                        command.title(),
                        command.summary(),
                        command.contentMarkdown(),
                        KnowledgeMaturity.SEED,
                        now,
                        command.articleSection());
        documents.saveAndFlush(DocumentEntity.from(document));
        assets.syncReferences(document.id(), actorId, document.contentMarkdown());
        composition.save(actorId, document.id(), command.links());
        connections.schedule(actorId);
        return document;
    }

    @Transactional(readOnly = true)
    public DocumentPage<DocumentSummaryView> list(
            String actorId, ArchiveFilter archiveFilter, int page, int size) {
        return list(actorId, archiveFilter, page, size, "");
    }

    @Transactional(readOnly = true)
    public DocumentPage<DocumentSummaryView> list(
            String actorId, ArchiveFilter archiveFilter, int page, int size, String query) {
        if (query == null || query.length() > 200) {
            throw new ContentException(
                    DOCUMENT_VALIDATION_FAILED, "Title query must be at most 200 characters");
        }
        String titlePattern =
                "%"
                        + query.strip()
                                .toLowerCase(Locale.ROOT)
                                .replace("!", "!!")
                                .replace("%", "!%")
                                .replace("_", "!_")
                        + "%";
        PageRequest pageable = PageRequest.of(page, size, DOCUMENT_ORDER);
        Page<DocumentSummaryProjection> result =
                documents.findOwnerPage(actorId, archiveFilter.name(), titlePattern, pageable);
        return new DocumentPage<>(
                result.map(DocumentSummaryView::from).getContent(),
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages());
    }

    @Transactional(readOnly = true)
    public DocumentAggregate get(String actorId, UUID documentId) {
        return ownedEntity(actorId, documentId).toAggregate();
    }

    @Transactional(readOnly = true)
    public List<ReadingPathService.ArticleMembership> series(String actorId, UUID documentId) {
        ownedEntity(actorId, documentId);
        return composition.series(actorId, documentId);
    }

    @Transactional
    public DocumentAggregate update(String actorId, UUID documentId, UpdateDocument command) {
        connections.lock(actorId);
        publication.lockArticleGraph(actorId);
        DocumentEntity entity = ownedArticleForEditing(actorId, documentId);
        DocumentAggregate document = entity.toAggregate();
        requireExpectedRevision(document, command.expectedRevisionNumber());
        return saveCurrent(
                actorId,
                entity,
                document,
                new DocumentAggregate.EditValues(
                        command.title(),
                        command.summary(),
                        command.contentMarkdown(),
                        command.lifecycle(),
                        document.knowledgeMaturity(),
                        command.articleSection()),
                command.changeReason(),
                command.links());
    }

    @Transactional
    public DocumentAggregate restoreRevision(
            String actorId, UUID documentId, int revisionNumber, int expectedRevisionNumber) {
        connections.lock(actorId);
        publication.lockArticleGraph(actorId);
        DocumentEntity entity = ownedArticleForEditing(actorId, documentId);
        DocumentAggregate document = entity.toAggregate();
        requireExpectedRevision(document, expectedRevisionNumber);
        DocumentRevisionEntity revision =
                revisions
                        .findByDocumentIdAndRevisionNumber(documentId, revisionNumber)
                        .orElseThrow(
                                () ->
                                        new ContentException(
                                                DOCUMENT_NOT_FOUND,
                                                "Document revision was not found"));
        return saveCurrent(
                actorId,
                entity,
                document,
                new DocumentAggregate.EditValues(
                        revision.getTitle(),
                        revision.getSummary(),
                        revision.getContentMarkdown(),
                        document.lifecycle(),
                        document.knowledgeMaturity(),
                        document.articleSection()),
                null,
                null);
    }

    private DocumentAggregate saveCurrent(
            String actorId,
            DocumentEntity entity,
            DocumentAggregate document,
            DocumentAggregate.EditValues values,
            String changeReason,
            ArticleLinks links) {
        Instant now = clock.instant();
        String previousTitle = document.title();
        String previousSummary = document.summary();
        String previousBody = document.contentMarkdown();
        boolean edited = document.edit(values, now);
        boolean textChanged =
                !java.util.Objects.equals(previousTitle, document.title())
                        || !java.util.Objects.equals(previousSummary, document.summary())
                        || !java.util.Objects.equals(previousBody, document.contentMarkdown());
        boolean linksChanged = composition.save(actorId, document.id(), links);
        if (!edited) {
            if (!linksChanged) {
                return document;
            }
            document.classificationChanged(now);
        }
        boolean refreshPublic =
                document.lifecycle() == DocumentLifecycle.PUBLISHED
                        && document.visibility() == DocumentVisibility.PUBLIC;
        if (refreshPublic) {
            publication.validatePublicMarkdown(document.contentMarkdown());
            document.updatePublishedRevision();
        }
        assets.syncReferences(document.id(), actorId, document.contentMarkdown());
        String reason = normalizeReason(changeReason);
        persistCurrent(entity, document);
        if (refreshPublic && textChanged) {
            revisions.save(DocumentRevisionEntity.from(document, reason));
        }
        connections.schedule(actorId);
        return document;
    }

    @Transactional(readOnly = true)
    public DocumentPage<DocumentRevisionSummaryView> listRevisions(
            String actorId, UUID documentId, int page, int size) {
        ownedEntity(actorId, documentId);
        Page<DocumentRevisionSummaryProjection> result =
                revisions.findProjectedByDocumentId(
                        documentId, PageRequest.of(page, size, REVISION_ORDER));
        return new DocumentPage<>(
                result.map(DocumentRevisionSummaryView::from).getContent(),
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages());
    }

    @Transactional(readOnly = true)
    public DocumentRevisionView getRevision(String actorId, UUID documentId, int revisionNumber) {
        ownedEntity(actorId, documentId);
        return revisions
                .findByDocumentIdAndRevisionNumber(documentId, revisionNumber)
                .map(DocumentRevisionView::from)
                .orElseThrow(
                        () ->
                                new ContentException(
                                        DOCUMENT_NOT_FOUND, "Document revision was not found"));
    }

    private DocumentEntity ownedArticleForEditing(String actorId, UUID documentId) {
        DocumentEntity entity = ownedEntity(actorId, documentId);
        if (entity.toAggregate().type() != DocumentType.KNOWLEDGE) {
            throw new ContentException(
                    ContentErrorCode.DOCUMENT_TRANSITION_INVALID, "Historical notes are read-only");
        }
        return entity;
    }

    private DocumentEntity ownedEntity(String actorId, UUID documentId) {
        return documents
                .findByIdAndOwnerProviderId(documentId, actorId)
                .orElseThrow(
                        () -> new ContentException(DOCUMENT_NOT_FOUND, "Document was not found"));
    }

    private void persistCurrent(DocumentEntity entity, DocumentAggregate document) {
        entity.apply(document);
        documents.flush();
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

    public record CreateDocument(
            DocumentType type,
            String title,
            String summary,
            String contentMarkdown,
            KnowledgeMaturity knowledgeMaturity,
            ArticleSection articleSection,
            ArticleLinks links) {
        public CreateDocument(
                DocumentType type,
                String title,
                String summary,
                String contentMarkdown,
                KnowledgeMaturity knowledgeMaturity) {
            this(type, title, summary, contentMarkdown, knowledgeMaturity, null, null);
        }
    }

    public record UpdateDocument(
            int expectedRevisionNumber,
            String title,
            String summary,
            String contentMarkdown,
            DocumentLifecycle lifecycle,
            KnowledgeMaturity knowledgeMaturity,
            String changeReason,
            ArticleSection articleSection,
            ArticleLinks links) {
        public UpdateDocument(
                int expectedRevisionNumber,
                String title,
                String summary,
                String contentMarkdown,
                DocumentLifecycle lifecycle,
                KnowledgeMaturity knowledgeMaturity,
                String changeReason) {
            this(
                    expectedRevisionNumber,
                    title,
                    summary,
                    contentMarkdown,
                    lifecycle,
                    knowledgeMaturity,
                    changeReason,
                    null,
                    null);
        }
    }
}
