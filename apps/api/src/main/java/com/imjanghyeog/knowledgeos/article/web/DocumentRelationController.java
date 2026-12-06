package com.imjanghyeog.knowledgeos.article.web;

import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.article.application.RelatedDocument;
import com.imjanghyeog.knowledgeos.article.application.DocumentRelationService;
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
import org.springframework.web.bind.annotation.RequestParam;
import com.imjanghyeog.knowledgeos.article.application.DocumentPage;

@RestController
@RequestMapping("/api/workspace/documents/{id}")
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
public class DocumentRelationController {
    private final DocumentRelationService service;

    public DocumentRelationController(DocumentRelationService service) {
        this.service = service;
    }

    @GetMapping("/related")
    @Operation(summary = "Read optional working related links with the current document revision")
    ResponseEntity<RelatedDocumentResponse> get(Authentication owner, @PathVariable UUID id) {
        return response(service.get(OwnerActor.id(owner), id));
    }

    @GetMapping("/related-candidates")
    @Operation(summary = "Find owned Knowledge documents with a stable slug for explicit selection")
    ResponseEntity<DocumentPage<RelatedDocument>> candidates(
            Authentication owner,
            @PathVariable UUID id,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.candidates(OwnerActor.id(owner), id, q, page, size));
    }

    private static ResponseEntity<RelatedDocumentResponse> response(
            DocumentRelationService.RelatedDocumentResult result) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        new RelatedDocumentResponse(
                                DocumentApiModels.DocumentResponse.from(result.document()),
                                result.relatedDocuments()));
    }

    public record RelatedDocumentResponse(
            DocumentApiModels.DocumentResponse document, List<RelatedDocument> relatedDocuments) {}
}
