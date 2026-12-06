package com.imjanghyeog.knowledgeos.article.web;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.AssetException;
import com.imjanghyeog.knowledgeos.article.application.DocumentAssetService;
import com.imjanghyeog.knowledgeos.article.application.DocumentAssetService.AssetMetadata;
import com.imjanghyeog.knowledgeos.article.application.ImageNormalizer;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import jakarta.servlet.http.HttpServletRequest;
import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
public class DocumentAssetController {
    private final DocumentAssetService service;

    public DocumentAssetController(DocumentAssetService service) {
        this.service = service;
    }

    @PostMapping(
            value = "/api/workspace/documents/{documentId}/assets",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @SecurityRequirement(name = "ownerSession")
    @Operation(summary = "Upload a bounded PNG/JPEG for this saved document; requires CSRF")
    @ApiResponses({
        @ApiResponse(
                responseCode = "201",
                description = "Stored normalized image metadata",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema = @Schema(implementation = AssetMetadata.class))),
        @ApiResponse(
                responseCode = "400",
                description = "ASSET_INVALID_IMAGE or ASSET_INVALID_REQUEST",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse
                                                                .class))),
        @ApiResponse(
                responseCode = "404",
                description = "ASSET_NOT_FOUND",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse
                                                                .class))),
        @ApiResponse(
                responseCode = "413",
                description = "ASSET_LIMIT_EXCEEDED",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse
                                                                .class))),
        @ApiResponse(
                responseCode = "401",
                description = "AUTHENTICATION_REQUIRED",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse
                                                                .class))),
        @ApiResponse(
                responseCode = "403",
                description = "OWNER_ACCESS_REQUIRED or CSRF_TOKEN_INVALID",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse.class)))
    })
    public ResponseEntity<AssetMetadata> upload(
            @PathVariable UUID documentId,
            Authentication principal,
            @RequestPart("file") MultipartFile file)
            throws IOException {
        if (file.getSize() > ImageNormalizer.MAX_UPLOAD_BYTES) {
            throw new AssetException(AssetException.Code.ASSET_LIMIT_EXCEEDED);
        }
        return ResponseEntity.status(201)
                .cacheControl(CacheControl.noStore())
                .body(
                        service.upload(
                                documentId,
                                actorId(principal),
                                file.getBytes(),
                                file.getContentType(),
                                file.getOriginalFilename()));
    }

    @GetMapping("/api/workspace/documents/{documentId}/assets")
    @SecurityRequirement(name = "ownerSession")
    @Operation(summary = "List this document's managed image metadata")
    @ApiResponses({
        @ApiResponse(
                responseCode = "400",
                description = "ASSET_INVALID_REQUEST",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse
                                                                .class))),
        @ApiResponse(
                responseCode = "404",
                description = "ASSET_NOT_FOUND",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse
                                                                .class))),
        @ApiResponse(
                responseCode = "401",
                description = "AUTHENTICATION_REQUIRED",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse
                                                                .class))),
        @ApiResponse(
                responseCode = "403",
                description = "OWNER_ACCESS_REQUIRED or CSRF_TOKEN_INVALID",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse.class)))
    })
    public ResponseEntity<List<AssetMetadata>> list(
            @PathVariable UUID documentId, Authentication principal) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.list(documentId, actorId(principal)));
    }

    @GetMapping("/api/workspace/assets/{assetId}")
    @SecurityRequirement(name = "ownerSession")
    @ApiResponses({
        @ApiResponse(
                responseCode = "400",
                description = "ASSET_INVALID_REQUEST",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse
                                                                .class))),
        @ApiResponse(
                responseCode = "404",
                description = "ASSET_NOT_FOUND",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse
                                                                .class))),
        @ApiResponse(
                responseCode = "401",
                description = "AUTHENTICATION_REQUIRED",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse
                                                                .class))),
        @ApiResponse(
                responseCode = "403",
                description = "OWNER_ACCESS_REQUIRED or CSRF_TOKEN_INVALID",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse.class)))
    })
    public ResponseEntity<byte[]> ownerImage(@PathVariable UUID assetId, Authentication principal) {
        return image(service.readOwner(assetId, actorId(principal)));
    }

    @GetMapping("/api/public/assets/{assetId}")
    @Operation(summary = "Read an image referenced by an eligible current publication snapshot")
    @ApiResponses({
        @ApiResponse(
                responseCode = "404",
                description = "ASSET_NOT_FOUND",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse.class)))
    })
    public ResponseEntity<byte[]> publicImage(@PathVariable String assetId) {
        try {
            return image(service.readPublic(UUID.fromString(assetId)));
        } catch (IllegalArgumentException exception) {
            throw new AssetException(AssetException.Code.ASSET_NOT_FOUND);
        }
    }

    @DeleteMapping("/api/workspace/assets/{assetId}")
    @SecurityRequirement(name = "ownerSession")
    @Operation(
            summary =
                    "Delete an image not referenced by working content or an active publication; requires CSRF")
    @ApiResponses({
        @ApiResponse(responseCode = "204", description = "Deleted", content = @Content),
        @ApiResponse(
                responseCode = "400",
                description = "ASSET_INVALID_REQUEST",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse
                                                                .class))),
        @ApiResponse(
                responseCode = "404",
                description = "ASSET_NOT_FOUND",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse
                                                                .class))),
        @ApiResponse(
                responseCode = "409",
                description = "ASSET_IN_USE",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse
                                                                .class))),
        @ApiResponse(
                responseCode = "401",
                description = "AUTHENTICATION_REQUIRED",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse
                                                                .class))),
        @ApiResponse(
                responseCode = "403",
                description = "OWNER_ACCESS_REQUIRED or CSRF_TOKEN_INVALID",
                content =
                        @Content(
                                mediaType = "application/json",
                                schema =
                                        @Schema(
                                                implementation =
                                                        AssetExceptionHandler.ErrorResponse.class)))
    })
    public ResponseEntity<Void> delete(@PathVariable UUID assetId, Authentication principal) {
        service.delete(assetId, actorId(principal));
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @ExceptionHandler({
        MethodArgumentTypeMismatchException.class,
        MissingServletRequestPartException.class
    })
    public ResponseEntity<AssetExceptionHandler.ErrorResponse> invalidRequest(
            HttpServletRequest request) {
        return ResponseEntity.badRequest()
                .cacheControl(CacheControl.noStore())
                .body(
                        new AssetExceptionHandler.ErrorResponse(
                                "ASSET_INVALID_REQUEST",
                                String.valueOf(
                                        request.getAttribute(
                                                CorrelationIdFilter.REQUEST_ATTRIBUTE))));
    }

    private static ResponseEntity<byte[]> image(DocumentAssetService.AssetBytes image) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Disposition", "inline")
                .contentType(MediaType.parseMediaType(image.contentType()))
                .body(image.bytes());
    }

    private static String actorId(Authentication principal) {
        return OwnerActor.id(principal);
    }
}
