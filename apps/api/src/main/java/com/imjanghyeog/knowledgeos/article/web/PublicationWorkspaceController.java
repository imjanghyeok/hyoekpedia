package com.imjanghyeog.knowledgeos.article.web;

import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.web.DocumentApiModels.DocumentResponse;
import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.article.web.PublicationApiModels.PublishRequest;
import com.imjanghyeog.knowledgeos.article.web.PublicationApiModels.UnpublishRequest;
import com.imjanghyeog.knowledgeos.article.application.PublicationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workspace/documents")
@Tag(
        name = "Workspace publication",
        description = "Owner-only review, preview, publish, and unpublish commands")
@SecurityRequirement(name = "ownerSession")
@ApiResponses({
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
                                                    PublicationApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "400",
            description =
                    "PUBLICATION_VALIDATION_FAILED, DOCUMENT_VALIDATION_FAILED, or invalid request",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    PublicationApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "404",
            description = "DOCUMENT_NOT_FOUND",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    PublicationApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "409",
            description =
                    "PUBLICATION_STATE_INVALID, SLUG_ALREADY_EXISTS, or STALE_DOCUMENT_REVISION",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    PublicationApiModels.ErrorResponse.class)))
})
public class PublicationWorkspaceController {

    private final PublicationService service;

    public PublicationWorkspaceController(PublicationService service) {
        this.service = service;
    }

    @PostMapping("/{documentId}/publish")
    @Operation(summary = "Publish a private article")
    ResponseEntity<DocumentResponse> publish(
            Authentication principal,
            @PathVariable UUID documentId,
            @RequestBody PublishRequest request) {
        requireBody(request);
        requireExpectedRevision(request.expectedRevisionNumber());
        return noStore(
                DocumentResponse.from(
                        service.publish(
                                actorId(principal),
                                documentId,
                                new PublicationService.PublishCommand(
                                        request.expectedRevisionNumber(),
                                        request.slug(),
                                        request.visibility(),
                                        request.changeReason()))));
    }

    @PostMapping("/{documentId}/unpublish")
    @Operation(
            summary = "Unpublish immediately while preserving the stable slug and private history")
    ResponseEntity<DocumentResponse> unpublish(
            Authentication principal,
            @PathVariable UUID documentId,
            @RequestBody UnpublishRequest request) {
        requireBody(request);
        requireExpectedRevision(request.expectedRevisionNumber());
        return noStore(
                DocumentResponse.from(
                        service.unpublish(
                                actorId(principal),
                                documentId,
                                request.expectedRevisionNumber(),
                                request.changeReason())));
    }

    private static String actorId(Authentication principal) {
        return OwnerActor.id(principal);
    }

    private static void requireExpectedRevision(int revisionNumber) {
        if (revisionNumber < 1) {
            throw new ContentException(
                    ContentErrorCode.DOCUMENT_VALIDATION_FAILED,
                    "Expected revision number must be positive");
        }
    }

    private static void requireBody(Object body) {
        if (body == null) {
            throw new ContentException(
                    ContentErrorCode.DOCUMENT_VALIDATION_FAILED, "A JSON request body is required");
        }
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
