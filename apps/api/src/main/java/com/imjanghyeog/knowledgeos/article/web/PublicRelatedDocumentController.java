package com.imjanghyeog.knowledgeos.article.web;

import java.util.List;

import com.imjanghyeog.knowledgeos.article.application.DocumentRelationService;
import com.imjanghyeog.knowledgeos.article.application.PublicDocumentSummary;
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
public class PublicRelatedDocumentController {
    private final DocumentRelationService service;

    public PublicRelatedDocumentController(DocumentRelationService service) {
        this.service = service;
    }

    @GetMapping("/api/public/documents/{slug}/related")
    @Operation(summary = "Read explicitly linked PUBLIC targets from an eligible direct source")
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
    ResponseEntity<List<PublicDocumentSummary>> related(@PathVariable String slug) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.publicRelated(slug));
    }
}
