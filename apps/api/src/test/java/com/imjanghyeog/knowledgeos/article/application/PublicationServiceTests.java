package com.imjanghyeog.knowledgeos.article.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.persistence.DocumentEntity;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentRevisionEntity;
import com.imjanghyeog.knowledgeos.article.persistence.DocumentRevisionJpaRepository;
import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.article.domain.DocumentAggregate;
import com.imjanghyeog.knowledgeos.article.domain.DocumentType;
import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;
import com.imjanghyeog.knowledgeos.article.persistence.PublicDocumentQueryRepository;
import com.imjanghyeog.knowledgeos.article.persistence.PublicationDocumentCommandRepository;
import org.junit.jupiter.api.Test;
import com.imjanghyeog.knowledgeos.article.application.DocumentAssetService;
import org.mockito.InOrder;
import org.springframework.dao.DataIntegrityViolationException;

class PublicationServiceTests {

    @Test
    void publicationFlushesStateBeforeAppendingRevision() {
        PublicationDocumentCommandRepository documents =
                mock(PublicationDocumentCommandRepository.class);
        DocumentRevisionJpaRepository revisions = mock(DocumentRevisionJpaRepository.class);
        PublicDocumentQueryRepository publicDocuments = mock(PublicDocumentQueryRepository.class);
        Instant now = Instant.parse("2026-08-12T01:00:00Z");
        PublicationService service =
                new PublicationService(
                        documents,
                        revisions,
                        publicDocuments,
                        mock(DocumentAssetService.class),
                        mock(
                                com.imjanghyeog.knowledgeos.article.application
                                        .DocumentPrerequisiteService.class),
                        new SlugPolicy(),
                        new SafeMarkdownRenderer(),
                        mock(
                                com.imjanghyeog.knowledgeos.article.application
                                        .ConnectionAnalysisPort.class),
                        Clock.fixed(now, ZoneOffset.UTC),
                        mock(
                                com.imjanghyeog.knowledgeos.article.persistence
                                        .PublicSearchQueryPlan.class));
        UUID documentId = UUID.randomUUID();
        DocumentAggregate aggregate =
                DocumentAggregate.create(
                        documentId,
                        "123456",
                        DocumentType.KNOWLEDGE,
                        "Publication",
                        null,
                        "Body",
                        KnowledgeMaturity.GROWING,
                        now.minusSeconds(120));
        when(documents.findByIdAndOwnerProviderId(documentId, "123456"))
                .thenReturn(Optional.of(DocumentEntity.from(aggregate)));
        when(documents.existsBySlugAndIdNot("publication", documentId)).thenReturn(false);

        service.publish(
                "123456",
                documentId,
                new PublicationService.PublishCommand(
                        1, "publication", DocumentVisibility.PUBLIC, null));

        InOrder order = inOrder(documents, revisions);
        order.verify(documents).flush();
        order.verify(revisions).save(any(DocumentRevisionEntity.class));
    }

    @Test
    void databaseSlugRaceKeepsTheStableConflictContract() {
        PublicationDocumentCommandRepository documents =
                mock(PublicationDocumentCommandRepository.class);
        DocumentRevisionJpaRepository revisions = mock(DocumentRevisionJpaRepository.class);
        PublicDocumentQueryRepository publicDocuments = mock(PublicDocumentQueryRepository.class);
        Instant now = Instant.parse("2026-08-12T01:00:00Z");
        PublicationService service =
                new PublicationService(
                        documents,
                        revisions,
                        publicDocuments,
                        mock(DocumentAssetService.class),
                        mock(
                                com.imjanghyeog.knowledgeos.article.application
                                        .DocumentPrerequisiteService.class),
                        new SlugPolicy(),
                        new SafeMarkdownRenderer(),
                        mock(
                                com.imjanghyeog.knowledgeos.article.application
                                        .ConnectionAnalysisPort.class),
                        Clock.fixed(now, ZoneOffset.UTC),
                        mock(
                                com.imjanghyeog.knowledgeos.article.persistence
                                        .PublicSearchQueryPlan.class));
        UUID documentId = UUID.randomUUID();
        DocumentAggregate aggregate =
                DocumentAggregate.create(
                        documentId,
                        "123456",
                        DocumentType.KNOWLEDGE,
                        "Race",
                        null,
                        "Body",
                        KnowledgeMaturity.SEED,
                        now.minusSeconds(120));
        when(documents.findByIdAndOwnerProviderId(documentId, "123456"))
                .thenReturn(Optional.of(DocumentEntity.from(aggregate)));
        when(documents.existsBySlugAndIdNot("slug-race", documentId)).thenReturn(false);
        org.mockito.Mockito.doThrow(new DataIntegrityViolationException("uq_documents_slug"))
                .when(documents)
                .flush();

        assertThatThrownBy(
                        () ->
                                service.publish(
                                        "123456",
                                        documentId,
                                        new PublicationService.PublishCommand(
                                                1, "slug-race", DocumentVisibility.PUBLIC, null)))
                .isInstanceOfSatisfying(
                        ContentException.class,
                        exception ->
                                assertThat(exception.code())
                                        .isEqualTo(ContentErrorCode.SLUG_ALREADY_EXISTS));
    }
}
