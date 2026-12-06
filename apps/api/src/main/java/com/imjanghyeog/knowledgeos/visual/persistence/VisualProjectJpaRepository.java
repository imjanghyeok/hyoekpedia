package com.imjanghyeog.knowledgeos.visual.persistence;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface VisualProjectJpaRepository extends JpaRepository<VisualProjectEntity, UUID> {

    Optional<VisualProjectEntity> findByIdAndOwnerProviderId(UUID id, String ownerProviderId);

    Page<VisualProjectSummaryProjection> findProjectedByOwnerProviderId(
            String ownerProviderId, Pageable pageable);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(
            """
            UPDATE VisualProjectEntity project
            SET project.schemaVersion = :schemaVersion,
                project.projectJson = :projectJson,
                project.currentRevisionNumber = :nextRevisionNumber,
                project.entityVersion = project.entityVersion + 1,
                project.updatedAt = :updatedAt
            WHERE project.id = :projectId
              AND project.ownerProviderId = :ownerProviderId
              AND project.currentRevisionNumber = :expectedRevisionNumber
            """)
    int updateIfCurrentRevisionMatches(
            @Param("projectId") UUID projectId,
            @Param("ownerProviderId") String ownerProviderId,
            @Param("expectedRevisionNumber") int expectedRevisionNumber,
            @Param("nextRevisionNumber") int nextRevisionNumber,
            @Param("schemaVersion") int schemaVersion,
            @Param("projectJson") JsonNode projectJson,
            @Param("updatedAt") Instant updatedAt);
}
