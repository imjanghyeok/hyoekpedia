package com.imjanghyeog.knowledgeos.article.application;

import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.persistence.DocumentEntity;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentPrerequisiteRepository;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentRelationRepository;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentRevisionEntity;
import com.imjanghyeog.knowledgeos.article.persistence.RelatedDocumentCommandRepository;
import com.imjanghyeog.knowledgeos.article.domain.DocumentAggregate;
import com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle;
import com.imjanghyeog.knowledgeos.article.domain.DocumentType;
import com.imjanghyeog.knowledgeos.article.application.PublicDocumentSummary;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DocumentPrerequisiteService {
    private final DocumentPrerequisiteRepository prerequisites;
    private final DocumentRelationRepository candidates;
    private final RelatedDocumentCommandRepository documents;

    public DocumentPrerequisiteService(
            DocumentPrerequisiteRepository prerequisites,
            DocumentRelationRepository candidates,
            RelatedDocumentCommandRepository documents) {
        this.prerequisites = prerequisites;
        this.candidates = candidates;
        this.documents = documents;
    }

    @Transactional(readOnly = true)
    public PrerequisiteResult get(String owner, UUID id) {
        return new PrerequisiteResult(
                documents
                        .findByIdAndOwnerProviderId(id, owner)
                        .orElseThrow(DocumentPrerequisiteService::missing)
                        .toAggregate(),
                prerequisites.working(id));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public boolean saveArticlePrerequisites(String owner, UUID id, List<UUID> ids) {
        if (ids == null
                || ids.size() > 20
                || ids.contains(id)
                || ids.stream().anyMatch(java.util.Objects::isNull)
                || new HashSet<>(ids).size() != ids.size()
                || !candidates.areOwnedCandidates(owner, ids)) {
            throw invalid();
        }
        List<UUID> previous = prerequisites.working(id).stream().map(RelatedDocument::id).toList();
        if (previous.equals(ids)) {
            return false;
        }
        prerequisites.replace(id, ids);
        validateGraph(owner);
        return true;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void lockPublicationGraph(String owner) {
        prerequisites.lockOwner(owner);
    }

    public void validateGraph(String owner) {
        if (prerequisites.hasCycle(owner)) {
            throw new ContentException(
                    ContentErrorCode.DOCUMENT_RELATION_CYCLE, "Prerequisite cycle is not allowed");
        }
    }

    @Transactional(readOnly = true)
    public List<PublicDocumentSummary> publicPrerequisites(String slug) {
        return prerequisites
                .publicPrerequisites(slug)
                .orElseThrow(DocumentPrerequisiteService::publicMissing);
    }

    @Transactional(readOnly = true)
    public Backlinks publicBacklinks(String slug) {
        return new Backlinks(
                prerequisites
                        .backlinks(slug, false)
                        .orElseThrow(DocumentPrerequisiteService::publicMissing),
                prerequisites
                        .backlinks(slug, true)
                        .orElseThrow(DocumentPrerequisiteService::publicMissing));
    }

    private static ContentException missing() {
        return new ContentException(ContentErrorCode.DOCUMENT_NOT_FOUND, "Document was not found");
    }

    private static ContentException publicMissing() {
        return new ContentException(
                ContentErrorCode.PUBLIC_DOCUMENT_NOT_FOUND, "Public document was not found");
    }

    private static ContentException invalid() {
        return new ContentException(
                ContentErrorCode.DOCUMENT_VALIDATION_FAILED, "Invalid prerequisite documents");
    }

    public record PrerequisiteResult(
            DocumentAggregate document, List<RelatedDocument> prerequisites) {}

    public record Backlinks(
            List<PublicDocumentSummary> relatedBy, List<PublicDocumentSummary> requiredBy) {}
}
