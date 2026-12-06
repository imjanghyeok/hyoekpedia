package com.imjanghyeog.knowledgeos.article.web;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import java.time.Instant;
import java.util.List;

import com.imjanghyeog.knowledgeos.article.application.DocumentPage;
import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;
import com.imjanghyeog.knowledgeos.article.domain.KnowledgeMaturity;
import com.imjanghyeog.knowledgeos.article.application.PublicDocumentSummary;
import com.imjanghyeog.knowledgeos.article.application.RenderedPublicDocument;
import io.swagger.v3.oas.annotations.media.Schema;

public final class PublicationApiModels {

    private PublicationApiModels() {}

    @Schema(name = "PublishDocumentRequest")
    public record PublishRequest(
            @Schema(minimum = "1", requiredMode = Schema.RequiredMode.REQUIRED)
                    int expectedRevisionNumber,
            @Schema(
                            maxLength = 120,
                            pattern = "^[a-z0-9]+(?:-[a-z0-9]+)*$",
                            requiredMode = Schema.RequiredMode.REQUIRED)
                    String slug,
            @Schema(
                            requiredMode = Schema.RequiredMode.REQUIRED,
                            allowableValues = {"PUBLIC"})
                    DocumentVisibility visibility,
            @Schema(maxLength = 500, nullable = true) String changeReason) {}

    @Schema(name = "UnpublishDocumentRequest")
    public record UnpublishRequest(
            @Schema(minimum = "1", requiredMode = Schema.RequiredMode.REQUIRED)
                    int expectedRevisionNumber,
            @Schema(maxLength = 500, nullable = true) String changeReason) {}

    @Schema(
            name = "PublicKnowledgeDocument",
            description =
                    "Approved public projection without raw Markdown, owner, source, or revision metadata")
    public record PublicDocumentResponse(
            String title,
            String slug,
            String summary,
            String renderedHtml,
            String renderingPolicyVersion,
            @Schema(description = "True only when discovery and search indexing are allowed")
                    boolean indexable,
            @Schema(
                            description =
                                    "Stable opaque Discussion term for PUBLISHED PUBLIC Knowledge",
                            nullable = true,
                            pattern = "^knowledge-[0-9a-f]{64}$")
                    String commentTerm,
            KnowledgeMaturity knowledgeMaturity,
            Instant publishedAt,
            Instant updatedAt,
            ArticleSection articleSection) {

        static PublicDocumentResponse from(RenderedPublicDocument document) {
            return new PublicDocumentResponse(
                    document.title(),
                    document.slug(),
                    document.summary(),
                    document.renderedHtml(),
                    document.renderingPolicyVersion(),
                    document.indexable(),
                    document.commentTerm(),
                    document.knowledgeMaturity(),
                    document.publishedAt(),
                    document.updatedAt(),
                    document.articleSection());
        }
    }

    @Schema(name = "PublicKnowledgeSummary")
    public record PublicSummaryResponse(
            String title,
            String slug,
            String summary,
            KnowledgeMaturity knowledgeMaturity,
            Instant publishedAt,
            Instant updatedAt,
            ArticleSection articleSection) {

        static PublicSummaryResponse from(PublicDocumentSummary document) {
            return new PublicSummaryResponse(
                    document.title(),
                    document.slug(),
                    document.summary(),
                    document.knowledgeMaturity(),
                    document.publishedAt(),
                    document.updatedAt(),
                    document.articleSection());
        }
    }

    @Schema(name = "PublicKnowledgePage")
    public record PublicPageResponse(
            List<PublicSummaryResponse> items,
            int page,
            int size,
            long totalElements,
            int totalPages) {

        static PublicPageResponse from(DocumentPage<PublicDocumentSummary> result) {
            return new PublicPageResponse(
                    result.items().stream().map(PublicSummaryResponse::from).toList(),
                    result.page(),
                    result.size(),
                    result.totalElements(),
                    result.totalPages());
        }
    }

    @Schema(name = "PublicationError")
    public record ErrorResponse(String code, String correlationId) {}
}
