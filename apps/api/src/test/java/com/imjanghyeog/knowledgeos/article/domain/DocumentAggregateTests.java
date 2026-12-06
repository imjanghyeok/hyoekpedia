package com.imjanghyeog.knowledgeos.article.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import org.junit.jupiter.api.Test;

class DocumentAggregateTests {

    private static final Instant NOW = Instant.parse("2026-08-12T00:00:00Z");

    @Test
    void createsPrivateTypeSpecificInitialStates() {
        DocumentAggregate note =
                DocumentAggregate.create(
                        UUID.randomUUID(),
                        "123456",
                        DocumentType.NOTE,
                        "Capture",
                        null,
                        "",
                        null,
                        NOW);
        DocumentAggregate knowledge =
                DocumentAggregate.create(
                        UUID.randomUUID(),
                        "123456",
                        DocumentType.KNOWLEDGE,
                        "Transactions",
                        null,
                        "Body",
                        KnowledgeMaturity.SEED,
                        NOW);

        assertThat(note.lifecycle()).isEqualTo(DocumentLifecycle.INBOX);
        assertThat(note.visibility()).isEqualTo(DocumentVisibility.PRIVATE);
        assertThat(knowledge.lifecycle()).isEqualTo(DocumentLifecycle.DRAFT);
        assertThat(knowledge.visibility()).isEqualTo(DocumentVisibility.PRIVATE);
    }

    @Test
    void knowledgeMaturityIsIndependentFromTypeAndRequiredOnlyForKnowledge() {
        assertThatThrownBy(
                        () ->
                                DocumentAggregate.create(
                                        UUID.randomUUID(),
                                        "123456",
                                        DocumentType.KNOWLEDGE,
                                        "Title",
                                        null,
                                        "Body",
                                        null,
                                        NOW))
                .isInstanceOfSatisfying(
                        ContentException.class,
                        exception ->
                                assertThat(exception.code())
                                        .isEqualTo(ContentErrorCode.KNOWLEDGE_MATURITY_REQUIRED));
        assertThatThrownBy(
                        () ->
                                DocumentAggregate.create(
                                        UUID.randomUUID(),
                                        "123456",
                                        DocumentType.NOTE,
                                        "Title",
                                        null,
                                        "Body",
                                        KnowledgeMaturity.SEED,
                                        NOW))
                .isInstanceOfSatisfying(
                        ContentException.class,
                        exception ->
                                assertThat(exception.code())
                                        .isEqualTo(
                                                ContentErrorCode.KNOWLEDGE_MATURITY_NOT_ALLOWED));
    }

    @Test
    void documentTypeIsRequiredBeforePersistence() {
        assertThatThrownBy(
                        () ->
                                DocumentAggregate.create(
                                        UUID.randomUUID(),
                                        "123456",
                                        null,
                                        "Title",
                                        null,
                                        "Body",
                                        null,
                                        NOW))
                .isInstanceOfSatisfying(
                        ContentException.class,
                        exception ->
                                assertThat(exception.code())
                                        .isEqualTo(ContentErrorCode.DOCUMENT_VALIDATION_FAILED));
    }

    @Test
    void explicitChangedSaveAppendsRevisionButUnchangedSaveDoesNot() {
        DocumentAggregate note =
                DocumentAggregate.create(
                        UUID.randomUUID(),
                        "123456",
                        DocumentType.NOTE,
                        "Capture",
                        null,
                        "Body",
                        null,
                        NOW);

        boolean changed =
                note.edit(
                        new DocumentAggregate.EditValues(
                                "Capture", null, "Updated", DocumentLifecycle.DRAFT, null),
                        NOW.plusSeconds(60));
        boolean unchanged =
                note.edit(
                        new DocumentAggregate.EditValues(
                                "Capture", null, "Updated", DocumentLifecycle.DRAFT, null),
                        NOW.plusSeconds(120));

        assertThat(changed).isTrue();
        assertThat(unchanged).isFalse();
        assertThat(note.currentRevisionNumber()).isEqualTo(2);
        assertThat(note.updatedAt()).isEqualTo(NOW.plusSeconds(60));
    }

    @Test
    void historicalArchivedDocumentsRemainReadOnly() {
        DocumentAggregate note =
                new DocumentAggregate(
                        UUID.randomUUID(),
                        "123456",
                        DocumentType.NOTE,
                        "Capture",
                        null,
                        "Body",
                        null,
                        DocumentLifecycle.ARCHIVED,
                        DocumentVisibility.PRIVATE,
                        null,
                        2,
                        NOW,
                        NOW.plusSeconds(60),
                        null,
                        NOW.plusSeconds(60));

        assertThatThrownBy(
                        () ->
                                note.edit(
                                        new DocumentAggregate.EditValues(
                                                "Changed",
                                                null,
                                                "Body",
                                                DocumentLifecycle.DRAFT,
                                                null),
                                        NOW.plusSeconds(120)))
                .isInstanceOfSatisfying(
                        ContentException.class,
                        exception ->
                                assertThat(exception.code())
                                        .isEqualTo(ContentErrorCode.DOCUMENT_ARCHIVED));

        assertThat(note.lifecycle()).isEqualTo(DocumentLifecycle.ARCHIVED);
        assertThat(note.currentRevisionNumber()).isEqualTo(2);
    }

    @Test
    void draftPublishesAndUnpublishesThroughDedicatedTransitions() {
        DocumentAggregate knowledge =
                DocumentAggregate.create(
                        UUID.randomUUID(),
                        "123456",
                        DocumentType.KNOWLEDGE,
                        "Transactions",
                        null,
                        "Body",
                        KnowledgeMaturity.GROWING,
                        NOW);

        knowledge.publish("postgres-transactions", DocumentVisibility.PUBLIC, NOW.plusSeconds(60));

        assertThat(knowledge.lifecycle()).isEqualTo(DocumentLifecycle.PUBLISHED);
        assertThat(knowledge.visibility()).isEqualTo(DocumentVisibility.PUBLIC);
        assertThat(knowledge.slug()).isEqualTo("postgres-transactions");
        assertThat(knowledge.publishedAt()).isEqualTo(NOW.plusSeconds(60));
        assertThat(knowledge.currentRevisionNumber()).isEqualTo(2);

        knowledge.unpublish(NOW.plusSeconds(90));

        assertThat(knowledge.lifecycle()).isEqualTo(DocumentLifecycle.DRAFT);
        assertThat(knowledge.visibility()).isEqualTo(DocumentVisibility.PRIVATE);
        assertThat(knowledge.slug()).isEqualTo("postgres-transactions");
        assertThat(knowledge.publishedAt()).isEqualTo(NOW.plusSeconds(60));
        assertThat(knowledge.currentRevisionNumber()).isEqualTo(3);
    }

    @Test
    void publicationRequiresKnowledgeWithTitleBodyAndPublicVisibility() {
        DocumentAggregate note =
                DocumentAggregate.create(
                        UUID.randomUUID(),
                        "123456",
                        DocumentType.NOTE,
                        "Capture",
                        null,
                        "Body",
                        null,
                        NOW);
        DocumentAggregate titleOnly =
                DocumentAggregate.create(
                        UUID.randomUUID(),
                        "123456",
                        DocumentType.KNOWLEDGE,
                        "Title",
                        null,
                        "",
                        KnowledgeMaturity.SEED,
                        NOW);

        assertThatThrownBy(
                        () -> note.publish("note", DocumentVisibility.PUBLIC, NOW.plusSeconds(30)))
                .isInstanceOfSatisfying(
                        ContentException.class,
                        exception ->
                                assertThat(exception.code())
                                        .isEqualTo(ContentErrorCode.PUBLICATION_STATE_INVALID));
        assertThatThrownBy(
                        () ->
                                titleOnly.publish(
                                        "title-only",
                                        DocumentVisibility.PUBLIC,
                                        NOW.plusSeconds(60)))
                .isInstanceOfSatisfying(
                        ContentException.class,
                        exception ->
                                assertThat(exception.code())
                                        .isEqualTo(ContentErrorCode.PUBLICATION_VALIDATION_FAILED));
        assertThatThrownBy(
                        () ->
                                titleOnly.publish(
                                        "title-only",
                                        DocumentVisibility.PRIVATE,
                                        NOW.plusSeconds(60)))
                .isInstanceOfSatisfying(
                        ContentException.class,
                        exception ->
                                assertThat(exception.code())
                                        .isEqualTo(ContentErrorCode.PUBLICATION_VALIDATION_FAILED));
    }

    @Test
    void firstPublishedSlugRemainsStableAcrossUnpublishAndRepublish() {
        DocumentAggregate knowledge =
                DocumentAggregate.create(
                        UUID.randomUUID(),
                        "123456",
                        DocumentType.KNOWLEDGE,
                        "Stable",
                        null,
                        "Body",
                        KnowledgeMaturity.VERIFIED,
                        NOW);
        knowledge.publish("stable-slug", DocumentVisibility.PUBLIC, NOW.plusSeconds(20));
        knowledge.unpublish(NOW.plusSeconds(30));

        assertThatThrownBy(
                        () ->
                                knowledge.publish(
                                        "changed-slug",
                                        DocumentVisibility.PUBLIC,
                                        NOW.plusSeconds(50)))
                .isInstanceOfSatisfying(
                        ContentException.class,
                        exception ->
                                assertThat(exception.code())
                                        .isEqualTo(ContentErrorCode.PUBLICATION_STATE_INVALID));
    }

    @Test
    void ordinaryEditCannotSetTheRetiredReviewState() {
        DocumentAggregate knowledge =
                DocumentAggregate.create(
                        UUID.randomUUID(),
                        "123456",
                        DocumentType.KNOWLEDGE,
                        "Review",
                        null,
                        "Body",
                        KnowledgeMaturity.SEED,
                        NOW);

        assertThatThrownBy(
                        () ->
                                knowledge.edit(
                                        new DocumentAggregate.EditValues(
                                                "Review",
                                                null,
                                                "Body",
                                                DocumentLifecycle.REVIEW,
                                                KnowledgeMaturity.SEED),
                                        NOW.plusSeconds(30)))
                .isInstanceOfSatisfying(
                        ContentException.class,
                        exception ->
                                assertThat(exception.code())
                                        .isEqualTo(ContentErrorCode.DOCUMENT_TRANSITION_INVALID));

        assertThat(knowledge.lifecycle()).isEqualTo(DocumentLifecycle.DRAFT);
    }

    @Test
    void publishingAnAlreadyPublicArticleRequiresUsingSave() {
        DocumentAggregate article =
                DocumentAggregate.create(
                        UUID.randomUUID(),
                        "123456",
                        DocumentType.KNOWLEDGE,
                        "Article",
                        null,
                        "Original",
                        KnowledgeMaturity.SEED,
                        NOW);
        article.publish("article", DocumentVisibility.PUBLIC, NOW.plusSeconds(1));
        article.edit(
                new DocumentAggregate.EditValues(
                        "Revised",
                        null,
                        "Changed",
                        DocumentLifecycle.PUBLISHED,
                        KnowledgeMaturity.SEED),
                NOW.plusSeconds(2));
        article.updatePublishedRevision();
        assertThat(article.title()).isEqualTo("Revised");
        assertThat(article.publishedAt()).isEqualTo(NOW.plusSeconds(1));
        assertThat(article.publishedRevisionNumber()).isEqualTo(article.currentRevisionNumber());
        assertThatThrownBy(
                        () ->
                                article.publish(
                                        "article", DocumentVisibility.PUBLIC, NOW.plusSeconds(3)))
                .isInstanceOfSatisfying(
                        ContentException.class,
                        exception ->
                                assertThat(exception.code())
                                        .isEqualTo(ContentErrorCode.PUBLICATION_STATE_INVALID));
    }
}
