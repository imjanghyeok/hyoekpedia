package com.imjanghyeog.knowledgeos.visual.persistence;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VisualProjectRevisionJpaRepository
        extends JpaRepository<VisualProjectRevisionEntity, UUID> {

    Page<VisualProjectRevisionSummaryProjection> findProjectedByProjectId(
            UUID projectId, Pageable pageable);

    Optional<VisualProjectRevisionEntity> findByProjectIdAndRevisionNumber(
            UUID projectId, int revisionNumber);
}
