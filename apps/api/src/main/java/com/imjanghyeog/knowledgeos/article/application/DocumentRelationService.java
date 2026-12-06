package com.imjanghyeog.knowledgeos.article.application;

import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.persistence.DocumentEntity;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentRelationRepository;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentRevisionEntity;
import com.imjanghyeog.knowledgeos.article.persistence.RelatedDocumentCommandRepository;
import com.imjanghyeog.knowledgeos.article.domain.DocumentAggregate;
import com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle;
import com.imjanghyeog.knowledgeos.article.application.PublicDocumentSummary;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DocumentRelationService {
    public static final int MAX_RELATED = 6;
    private final RelatedDocumentCommandRepository documents;
    private final DocumentRelationRepository relations;

    public DocumentRelationService(
            RelatedDocumentCommandRepository documents, DocumentRelationRepository relations) {
        this.documents = documents;
        this.relations = relations;
    }

    @Transactional(readOnly = true)
    public RelatedDocumentResult get(String ownerId, UUID id) {
        return new RelatedDocumentResult(owned(ownerId, id).toAggregate(), relations.working(id));
    }

    @Transactional(readOnly = true)
    public DocumentPage<RelatedDocument> candidates(
            String ownerId, UUID id, String query, int page, int size) {
        owned(ownerId, id);
        String term = query == null ? "" : query.strip();
        if (page < 0 || size < 1 || size > 100 || term.length() > 200 || term.indexOf('\0') >= 0) {
            throw invalid();
        }
        return relations.candidates(ownerId, id, term, page, size);
    }

    boolean saveArticleRelations(String owner, UUID id, List<UUID> targets) {
        validateTargets(id, targets);
        if (!relations.areOwnedCandidates(owner, targets)) {
            throw invalid();
        }
        if (relations.working(id).stream().map(RelatedDocument::id).toList().equals(targets)) {
            return false;
        }
        relations.replaceWorking(id, targets);
        return true;
    }

    private static void validateTargets(UUID id, List<UUID> targets) {
        if (targets == null
                || targets.size() > MAX_RELATED
                || targets.stream().anyMatch(java.util.Objects::isNull)
                || targets.contains(id)
                || new HashSet<>(targets).size() != targets.size()) {
            throw invalid();
        }
    }

    @Transactional(readOnly = true)
    public List<PublicDocumentSummary> publicRelated(String slug) {
        return relations
                .publicRelated(slug)
                .orElseThrow(
                        () ->
                                new ContentException(
                                        ContentErrorCode.PUBLIC_DOCUMENT_NOT_FOUND,
                                        "Public document was not found"));
    }

    private DocumentEntity owned(String ownerId, UUID id) {
        return documents
                .findByIdAndOwnerProviderId(id, ownerId)
                .orElseThrow(DocumentRelationService::notFound);
    }

    private static ContentException invalid() {
        return new ContentException(
                ContentErrorCode.DOCUMENT_VALIDATION_FAILED, "Invalid related documents");
    }

    private static ContentException notFound() {
        return new ContentException(ContentErrorCode.DOCUMENT_NOT_FOUND, "Document was not found");
    }

    public record RelatedDocumentResult(
            DocumentAggregate document, List<RelatedDocument> relatedDocuments) {}
}
