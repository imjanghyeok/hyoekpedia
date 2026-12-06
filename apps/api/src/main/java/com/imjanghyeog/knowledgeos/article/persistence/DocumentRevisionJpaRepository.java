package com.imjanghyeog.knowledgeos.article.persistence;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DocumentRevisionJpaRepository extends JpaRepository<DocumentRevisionEntity, UUID> {

    Page<DocumentRevisionSummaryProjection> findProjectedByDocumentId(
            UUID documentId, Pageable pageable);

    Optional<DocumentRevisionEntity> findByDocumentIdAndRevisionNumber(
            UUID documentId, int revisionNumber);
}
