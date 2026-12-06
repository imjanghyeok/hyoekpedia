package com.imjanghyeog.knowledgeos.article.persistence;

import java.util.Optional;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.persistence.DocumentEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PublicationDocumentCommandRepository extends JpaRepository<DocumentEntity, UUID> {

    Optional<DocumentEntity> findByIdAndOwnerProviderId(UUID id, String ownerProviderId);

    boolean existsBySlugAndIdNot(String slug, UUID id);
}
