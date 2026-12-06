package com.imjanghyeog.knowledgeos.article.web;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.ArticleLinks;
import com.imjanghyeog.knowledgeos.article.application.DocumentPage;
import com.imjanghyeog.knowledgeos.article.application.DocumentRevisionView;
import com.imjanghyeog.knowledgeos.article.application.DocumentRevisionSummaryView;
import com.imjanghyeog.knowledgeos.article.application.DocumentSummaryView;
import com.imjanghyeog.knowledgeos.article.domain.DocumentAggregate;
import com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle;
import com.imjanghyeog.knowledgeos.article.domain.DocumentType;
import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;
import io.swagger.v3.oas.annotations.media.Schema;

public final class DocumentApiModels {

    private DocumentApiModels() {}

    @Schema(name = "CreateDocumentRequest")
    public record CreateRequest(
            @Schema(
                            allowableValues = {"KNOWLEDGE"},
                            description = "Omitted defaults to a blog post")
                    DocumentType type,
            @Schema(maxLength = 200, example = "PostgreSQL transaction notes") String title,
            @Schema(maxLength = 1000, nullable = true) String summary,
            @Schema(maxLength = 200000, requiredMode = Schema.RequiredMode.REQUIRED)
                    String contentMarkdown,
            @Schema(
                            nullable = true,
                            description =
                                    "Legacy input accepted for compatibility; no longer editable")
                    KnowledgeMaturity knowledgeMaturity,
            @Schema(nullable = true, description = "KNOWLEDGE only; omitted defaults to JOURNAL")
                    ArticleSection articleSection,
            ArticleLinks links) {}

    @Schema(name = "UpdateDocumentRequest")
    public record UpdateRequest(
            @Schema(minimum = "1", requiredMode = Schema.RequiredMode.REQUIRED)
                    int expectedRevisionNumber,
            @Schema(maxLength = 200) String title,
            @Schema(maxLength = 1000, nullable = true) String summary,
            @Schema(maxLength = 200000, requiredMode = Schema.RequiredMode.REQUIRED)
                    String contentMarkdown,
            @Schema(
                            requiredMode = Schema.RequiredMode.REQUIRED,
                            description =
                                    "Retain INBOX/DRAFT/PUBLISHED; editing REVIEW invalidates review and returns DRAFT. "
                                            + "An article save keeps the existing publication state")
                    DocumentLifecycle lifecycle,
            @Schema(
                            nullable = true,
                            description =
                                    "Legacy input accepted for compatibility; no longer editable")
                    KnowledgeMaturity knowledgeMaturity,
            @Schema(maxLength = 500, nullable = true) String changeReason,
            @Schema(nullable = true, description = "Omitted retains the current article section")
                    ArticleSection articleSection,
            ArticleLinks links) {}

    @Schema(name = "DocumentRevisionCommand")
    public record RevisionCommand(
            @Schema(minimum = "1", requiredMode = Schema.RequiredMode.REQUIRED)
                    int expectedRevisionNumber,
            @Schema(maxLength = 500, nullable = true) String changeReason) {}

    @Schema(name = "WorkspaceDocument")
    public record DocumentResponse(
            UUID id,
            DocumentType type,
            String title,
            String slug,
            String summary,
            String contentMarkdown,
            DocumentLifecycle lifecycle,
            DocumentVisibility visibility,
            KnowledgeMaturity knowledgeMaturity,
            int currentRevisionNumber,
            Instant createdAt,
            Instant updatedAt,
            @Schema(description = "First known publication time, retained after unpublish")
                    Instant publishedAt,
            Instant archivedAt,
            @Schema(nullable = true, description = "Most recent public save version")
                    Integer publishedRevisionNumber,
            ArticleSection articleSection) {

        public static DocumentResponse from(DocumentAggregate document) {
            return new DocumentResponse(
                    document.id(),
                    document.type(),
                    document.title(),
                    document.slug(),
                    document.summary(),
                    document.contentMarkdown(),
                    document.lifecycle(),
                    document.visibility(),
                    document.knowledgeMaturity(),
                    document.currentRevisionNumber(),
                    document.createdAt(),
                    document.updatedAt(),
                    document.publishedAt(),
                    document.archivedAt(),
                    document.publishedRevisionNumber(),
                    document.articleSection());
        }
    }

    @Schema(name = "WorkspaceDocumentPage")
    public record DocumentPageResponse(
            List<DocumentSummaryResponse> items,
            int page,
            int size,
            long totalElements,
            int totalPages) {

        static DocumentPageResponse from(DocumentPage<DocumentSummaryView> result) {
            return new DocumentPageResponse(
                    result.items().stream().map(DocumentSummaryResponse::from).toList(),
                    result.page(),
                    result.size(),
                    result.totalElements(),
                    result.totalPages());
        }
    }

    @Schema(
            name = "WorkspaceDocumentSummary",
            description =
                    "Private list item without canonical Markdown body or publication timestamps")
    public record DocumentSummaryResponse(
            UUID id,
            DocumentType type,
            String title,
            String summary,
            DocumentLifecycle lifecycle,
            DocumentVisibility visibility,
            KnowledgeMaturity knowledgeMaturity,
            int currentRevisionNumber,
            Instant updatedAt,
            Instant archivedAt) {

        static DocumentSummaryResponse from(DocumentSummaryView document) {
            return new DocumentSummaryResponse(
                    document.id(),
                    document.type(),
                    document.title(),
                    document.summary(),
                    document.lifecycle(),
                    document.visibility(),
                    document.knowledgeMaturity(),
                    document.currentRevisionNumber(),
                    document.updatedAt(),
                    document.archivedAt());
        }
    }

    @Schema(name = "DocumentRevisionSummary")
    public record RevisionSummaryResponse(
            int revisionNumber, String title, String changeReason, Instant createdAt) {

        static RevisionSummaryResponse from(DocumentRevisionSummaryView revision) {
            return new RevisionSummaryResponse(
                    revision.revisionNumber(),
                    revision.title(),
                    revision.changeReason(),
                    revision.createdAt());
        }
    }

    @Schema(name = "DocumentRevisionPage")
    public record RevisionPageResponse(
            List<RevisionSummaryResponse> items,
            int page,
            int size,
            long totalElements,
            int totalPages) {

        static RevisionPageResponse from(DocumentPage<DocumentRevisionSummaryView> result) {
            return new RevisionPageResponse(
                    result.items().stream().map(RevisionSummaryResponse::from).toList(),
                    result.page(),
                    result.size(),
                    result.totalElements(),
                    result.totalPages());
        }
    }

    @Schema(name = "DocumentRevision")
    public record RevisionResponse(
            UUID documentId,
            int revisionNumber,
            String title,
            String summary,
            String contentMarkdown,
            String changeReason,
            Instant createdAt) {

        static RevisionResponse from(DocumentRevisionView revision) {
            return new RevisionResponse(
                    revision.documentId(),
                    revision.revisionNumber(),
                    revision.title(),
                    revision.summary(),
                    revision.contentMarkdown(),
                    revision.changeReason(),
                    revision.createdAt());
        }
    }

    @Schema(name = "WorkspaceError")
    public record ErrorResponse(String code, String correlationId) {}
}
