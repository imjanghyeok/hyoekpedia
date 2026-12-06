package com.imjanghyeog.knowledgeos.article.web;

import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.article.application.DocumentTag;
import com.imjanghyeog.knowledgeos.article.application.DocumentTagService;
import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workspace/documents/{id}/tags")
@SecurityRequirement(name = "ownerSession")
@ApiResponses({
    @ApiResponse(
            responseCode = "400",
            description = "DOCUMENT_VALIDATION_FAILED",
            content =
                    @Content(
                            mediaType = "application/json",
                            schema =
                                    @Schema(
                                            implementation =
                                                    DocumentApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "401",
            description = "AUTHENTICATION_REQUIRED",
            content =
                    @Content(
                            mediaType = "application/json",
                            schema =
                                    @Schema(
                                            implementation =
                                                    DocumentApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "403",
            description = "OWNER_ACCESS_REQUIRED or CSRF_TOKEN_INVALID",
            content =
                    @Content(
                            mediaType = "application/json",
                            schema =
                                    @Schema(
                                            implementation =
                                                    DocumentApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "404",
            description = "DOCUMENT_NOT_FOUND",
            content =
                    @Content(
                            mediaType = "application/json",
                            schema =
                                    @Schema(
                                            implementation =
                                                    DocumentApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "409",
            description = "STALE_DOCUMENT_REVISION or DOCUMENT_ARCHIVED",
            content =
                    @Content(
                            mediaType = "application/json",
                            schema =
                                    @Schema(
                                            implementation =
                                                    DocumentApiModels.ErrorResponse.class)))
})
public class DocumentTagController {
    private final DocumentTagService service;

    public DocumentTagController(DocumentTagService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "Read optional working tags with the current document revision")
    ResponseEntity<TaggedDocumentResponse> get(Authentication owner, @PathVariable UUID id) {
        return response(service.get(actorId(owner), id));
    }

    private static String actorId(Authentication owner) {
        return OwnerActor.id(owner);
    }

    private static ResponseEntity<TaggedDocumentResponse> response(
            DocumentTagService.TaggedDocument result) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        new TaggedDocumentResponse(
                                DocumentApiModels.DocumentResponse.from(result.document()),
                                result.tags()));
    }

    public record TaggedDocumentResponse(
            DocumentApiModels.DocumentResponse document, List<DocumentTag> tags) {}
}
