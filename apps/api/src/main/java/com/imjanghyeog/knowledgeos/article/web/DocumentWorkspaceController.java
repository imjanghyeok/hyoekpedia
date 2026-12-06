package com.imjanghyeog.knowledgeos.article.web;

import java.net.URI;
import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.web.DocumentApiModels.CreateRequest;
import com.imjanghyeog.knowledgeos.article.web.DocumentApiModels.DocumentPageResponse;
import com.imjanghyeog.knowledgeos.article.web.DocumentApiModels.DocumentResponse;
import com.imjanghyeog.knowledgeos.article.web.DocumentApiModels.RevisionCommand;
import com.imjanghyeog.knowledgeos.article.web.DocumentApiModels.RevisionPageResponse;
import com.imjanghyeog.knowledgeos.article.web.DocumentApiModels.RevisionResponse;
import com.imjanghyeog.knowledgeos.article.web.DocumentApiModels.UpdateRequest;
import com.imjanghyeog.knowledgeos.article.application.ArchiveFilter;
import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.article.application.DocumentWorkspaceService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathService.ArticleMembership;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workspace/documents")
@Tag(
        name = "Workspace documents",
        description = "Owner-only private Markdown authoring and revision history")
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
                                                    DocumentApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "403",
            description = "OWNER_ACCESS_REQUIRED or CSRF_TOKEN_INVALID",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    DocumentApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "400",
            description = "DOCUMENT_VALIDATION_FAILED or invalid request",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    DocumentApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "404",
            description = "DOCUMENT_NOT_FOUND",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    DocumentApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "409",
            description =
                    "STALE_DOCUMENT_REVISION, DOCUMENT_ARCHIVED, or DOCUMENT_TRANSITION_INVALID",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    DocumentApiModels.ErrorResponse.class)))
})
public class DocumentWorkspaceController {

    private final DocumentWorkspaceService service;

    public DocumentWorkspaceController(DocumentWorkspaceService service) {
        this.service = service;
    }

    @PostMapping
    @Operation(summary = "Create a private note or knowledge draft")
    @ApiResponse(responseCode = "201", description = "Document and initial revision created")
    ResponseEntity<DocumentResponse> create(
            Authentication principal, @RequestBody CreateRequest request) {
        requireBody(request);
        DocumentResponse response =
                DocumentResponse.from(
                        service.create(
                                actorId(principal),
                                new DocumentWorkspaceService.CreateDocument(
                                        request.type(),
                                        request.title(),
                                        request.summary(),
                                        request.contentMarkdown(),
                                        request.knowledgeMaturity(),
                                        request.articleSection(),
                                        request.links())));
        return ResponseEntity.created(URI.create("/api/workspace/documents/" + response.id()))
                .cacheControl(CacheControl.noStore())
                .body(response);
    }

    @GetMapping
    @Operation(summary = "List owner documents with deterministic pagination")
    @ApiResponse(responseCode = "200", description = "Document page")
    ResponseEntity<DocumentPageResponse> list(
            Authentication principal,
            @RequestParam(defaultValue = "ACTIVE") ArchiveFilter archive,
            @RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        requirePage(page, size);
        return noStore(
                DocumentPageResponse.from(
                        service.list(actorId(principal), archive, page, size, q)));
    }

    @GetMapping("/{documentId}")
    @Operation(summary = "Read a private document")
    @ApiResponse(responseCode = "200", description = "Document detail")
    ResponseEntity<DocumentResponse> get(Authentication principal, @PathVariable UUID documentId) {
        return noStore(DocumentResponse.from(service.get(actorId(principal), documentId)));
    }

    @GetMapping("/{documentId}/series")
    @Operation(summary = "List the article's editable series memberships")
    ResponseEntity<List<ArticleMembership>> series(
            Authentication principal, @PathVariable UUID documentId) {
        return noStore(service.series(actorId(principal), documentId));
    }

    @PutMapping("/{documentId}")
    @Operation(
            summary =
                    "Save a changed article and immediately update its public content when already public")
    @ApiResponse(
            responseCode = "200",
            description = "Updated document; unchanged saves do not append a revision")
    ResponseEntity<DocumentResponse> update(
            Authentication principal,
            @PathVariable UUID documentId,
            @RequestBody UpdateRequest request) {
        requireBody(request);
        requireExpectedRevision(request.expectedRevisionNumber());
        return noStore(
                DocumentResponse.from(
                        service.update(
                                actorId(principal),
                                documentId,
                                new DocumentWorkspaceService.UpdateDocument(
                                        request.expectedRevisionNumber(),
                                        request.title(),
                                        request.summary(),
                                        request.contentMarkdown(),
                                        request.lifecycle(),
                                        request.knowledgeMaturity(),
                                        request.changeReason(),
                                        request.articleSection(),
                                        request.links()))));
    }

    @PostMapping("/{documentId}/revisions/{revisionNumber}/restore")
    @Operation(summary = "Restore a revision's title, summary and body")
    ResponseEntity<DocumentResponse> restoreRevision(
            Authentication principal,
            @PathVariable UUID documentId,
            @PathVariable int revisionNumber,
            @RequestBody RevisionCommand request) {
        requireBody(request);
        requireExpectedRevision(request.expectedRevisionNumber());
        return noStore(
                DocumentResponse.from(
                        service.restoreRevision(
                                actorId(principal),
                                documentId,
                                revisionNumber,
                                request.expectedRevisionNumber())));
    }

    @GetMapping("/{documentId}/revisions")
    @Operation(summary = "List private revision metadata newest first")
    @ApiResponse(responseCode = "200", description = "Revision page")
    ResponseEntity<RevisionPageResponse> listRevisions(
            Authentication principal,
            @PathVariable UUID documentId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        requirePage(page, size);
        return noStore(
                RevisionPageResponse.from(
                        service.listRevisions(actorId(principal), documentId, page, size)));
    }

    @GetMapping("/{documentId}/revisions/{revisionNumber}")
    @Operation(summary = "Read a private revision snapshot for recovery")
    @ApiResponse(responseCode = "200", description = "Revision snapshot")
    ResponseEntity<RevisionResponse> getRevision(
            Authentication principal,
            @PathVariable UUID documentId,
            @PathVariable int revisionNumber) {
        requireExpectedRevision(revisionNumber);
        return noStore(
                RevisionResponse.from(
                        service.getRevision(actorId(principal), documentId, revisionNumber)));
    }

    private static String actorId(Authentication principal) {
        return OwnerActor.id(principal);
    }

    private static void requirePage(int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ContentException(
                    ContentErrorCode.DOCUMENT_VALIDATION_FAILED,
                    "Page must be non-negative and size must be between 1 and 100");
        }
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
