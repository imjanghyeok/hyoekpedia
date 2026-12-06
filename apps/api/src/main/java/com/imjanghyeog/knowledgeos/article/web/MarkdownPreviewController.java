package com.imjanghyeog.knowledgeos.article.web;

import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.article.domain.DocumentAggregate;
import com.imjanghyeog.knowledgeos.article.application.SafeMarkdownRenderer;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Renders unsaved owner text without creating a revision or approving publication. */
@RestController
@SecurityRequirement(name = "ownerSession")
public class MarkdownPreviewController {

    private final SafeMarkdownRenderer renderer;

    public MarkdownPreviewController(SafeMarkdownRenderer renderer) {
        this.renderer = renderer;
    }

    @PostMapping("/api/workspace/markdown-preview")
    @Operation(summary = "Preview unsaved Markdown without saving or approving it")
    @ApiResponses({
        @ApiResponse(
                responseCode = "200",
                description = "Sanitized authoring preview; no persisted change"),
        @ApiResponse(
                responseCode = "400",
                description = "PUBLICATION_VALIDATION_FAILED",
                content =
                        @Content(
                                schema =
                                        @Schema(
                                                implementation =
                                                        PublicationApiModels.ErrorResponse.class))),
        @ApiResponse(
                responseCode = "401",
                description = "AUTHENTICATION_REQUIRED",
                content =
                        @Content(
                                schema =
                                        @Schema(
                                                implementation =
                                                        PublicationApiModels.ErrorResponse.class))),
        @ApiResponse(
                responseCode = "403",
                description = "OWNER_ACCESS_REQUIRED or CSRF_TOKEN_INVALID",
                content =
                        @Content(
                                schema =
                                        @Schema(
                                                implementation =
                                                        PublicationApiModels.ErrorResponse.class)))
    })
    public ResponseEntity<PreviewResponse> preview(@RequestBody PreviewRequest request) {
        if (request == null
                || request.contentMarkdown() == null
                || request.contentMarkdown().length() > DocumentAggregate.BODY_MAX_LENGTH) {
            throw new ContentException(
                    ContentErrorCode.PUBLICATION_VALIDATION_FAILED,
                    "Markdown is required and must fit the document body limit");
        }
        SafeMarkdownRenderer.RenderedMarkdown result =
                renderer.renderWorkspace(request.contentMarkdown());
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new PreviewResponse(result.html(), result.policyVersion()));
    }

    @Schema(name = "UnsavedMarkdownPreviewRequest")
    public record PreviewRequest(
            @Schema(
                            maxLength = DocumentAggregate.BODY_MAX_LENGTH,
                            requiredMode = Schema.RequiredMode.REQUIRED)
                    String contentMarkdown) {}

    @Schema(name = "UnsavedMarkdownPreviewResponse")
    public record PreviewResponse(String renderedHtml, String renderingPolicyVersion) {}
}
