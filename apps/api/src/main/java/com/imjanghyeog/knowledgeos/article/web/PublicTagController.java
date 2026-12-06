package com.imjanghyeog.knowledgeos.article.web;

import java.util.List;

import com.imjanghyeog.knowledgeos.article.application.DocumentTag;
import com.imjanghyeog.knowledgeos.article.application.DocumentTagService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PublicTagController {
    private final DocumentTagService service;

    public PublicTagController(DocumentTagService service) {
        this.service = service;
    }

    @GetMapping("/api/public/tags")
    @Operation(summary = "List only tags attached to eligible PUBLIC snapshots; no document counts")
    ResponseEntity<List<DocumentTag>> catalogue() {
        return response(service.publicCatalogue());
    }

    @GetMapping("/api/public/documents/{slug}/tags")
    @ApiResponse(
            responseCode = "404",
            description = "PUBLIC_DOCUMENT_NOT_FOUND",
            content =
                    @Content(
                            mediaType = "application/json",
                            schema =
                                    @Schema(
                                            implementation =
                                                    PublicationApiModels.ErrorResponse.class)))
    @Operation(summary = "Read published tags for an eligible PUBLIC document")
    ResponseEntity<List<DocumentTag>> document(@PathVariable String slug) {
        return response(service.publicDocumentTags(slug));
    }

    private static ResponseEntity<List<DocumentTag>> response(List<DocumentTag> tags) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(tags);
    }
}
