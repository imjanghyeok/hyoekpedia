package com.imjanghyeog.knowledgeos.article.application;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.persistence.DocumentEntity;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentJpaRepository;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentRevisionJpaRepository;
import com.imjanghyeog.knowledgeos.article.domain.DocumentAggregate;
import com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle;
import com.imjanghyeog.knowledgeos.article.domain.DocumentType;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;
import org.junit.jupiter.api.Test;
import com.imjanghyeog.knowledgeos.article.application.DocumentAssetService;
import com.imjanghyeog.knowledgeos.article.application.PublicationService;

class DocumentWorkspaceServiceTests {

    @Test
    void draftSaveFlushesTheDocumentWithoutWritingHistory() {
        DocumentJpaRepository documents = mock(DocumentJpaRepository.class);
        DocumentRevisionJpaRepository revisions = mock(DocumentRevisionJpaRepository.class);
        DocumentWorkspaceService service =
                new DocumentWorkspaceService(
                        documents,
                        revisions,
                        mock(DocumentAssetService.class),
                        mock(ConnectionAnalysisPort.class),
                        mock(PublicationService.class),
                        mock(ArticleComposition.class));
        UUID documentId = UUID.randomUUID();
        DocumentAggregate aggregate =
                DocumentAggregate.create(
                        documentId,
                        "123456",
                        DocumentType.KNOWLEDGE,
                        "Original",
                        null,
                        "Body",
                        KnowledgeMaturity.SEED,
                        Instant.parse("2026-08-12T00:00:00Z"));
        when(documents.findByIdAndOwnerProviderId(documentId, "123456"))
                .thenReturn(Optional.of(DocumentEntity.from(aggregate)));

        service.update(
                "123456",
                documentId,
                new DocumentWorkspaceService.UpdateDocument(
                        1,
                        "Changed",
                        null,
                        "Body",
                        DocumentLifecycle.DRAFT,
                        null,
                        "Concurrent update"));

        verify(documents).flush();
        verifyNoInteractions(revisions);
    }
}
