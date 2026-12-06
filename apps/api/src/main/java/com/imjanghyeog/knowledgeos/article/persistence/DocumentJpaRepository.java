package com.imjanghyeog.knowledgeos.article.persistence;

import java.util.Optional;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DocumentJpaRepository extends JpaRepository<DocumentEntity, UUID> {

    @Query(
            """
            select d from DocumentEntity d
            where d.ownerProviderId = :owner
              and (:view = 'ALL'
                or (:view = 'ACTIVE' and d.lifecycle <> com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle.ARCHIVED)
                or (:view = 'ARCHIVED' and d.lifecycle = com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle.ARCHIVED)
                or (:view = 'PUBLISHED' and d.lifecycle = com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle.PUBLISHED)
                or (:view = 'DRAFTS' and d.lifecycle not in (
                    com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle.PUBLISHED,
                    com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle.ARCHIVED)))
              and lower(d.title) like :titlePattern escape '!'
            """)
    Page<DocumentSummaryProjection> findOwnerPage(
            @Param("owner") String owner,
            @Param("view") String view,
            @Param("titlePattern") String titlePattern,
            Pageable pageable);

    Optional<DocumentEntity> findByIdAndOwnerProviderId(UUID id, String ownerProviderId);

    Page<DocumentSummaryProjection> findProjectedByOwnerProviderId(
            String ownerProviderId, Pageable pageable);

    Page<DocumentSummaryProjection> findProjectedByOwnerProviderIdAndLifecycle(
            String ownerProviderId, DocumentLifecycle lifecycle, Pageable pageable);

    Page<DocumentSummaryProjection> findProjectedByOwnerProviderIdAndLifecycleNot(
            String ownerProviderId, DocumentLifecycle lifecycle, Pageable pageable);
}
