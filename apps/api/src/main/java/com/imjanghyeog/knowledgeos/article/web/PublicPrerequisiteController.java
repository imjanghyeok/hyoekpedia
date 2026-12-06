package com.imjanghyeog.knowledgeos.article.web;

import java.util.List;

import com.imjanghyeog.knowledgeos.article.application.DocumentPrerequisiteService;
import com.imjanghyeog.knowledgeos.article.application.PublicDocumentSummary;
import io.swagger.v3.oas.annotations.Operation;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public/documents/{slug}")
public class PublicPrerequisiteController {
    private final DocumentPrerequisiteService service;

    public PublicPrerequisiteController(DocumentPrerequisiteService service) {
        this.service = service;
    }

    @GetMapping("/prerequisites")
    @Operation(summary = "Read only PUBLIC prerequisite snapshots for an eligible PUBLIC document")
    ResponseEntity<List<PublicDocumentSummary>> prerequisites(@PathVariable String slug) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.publicPrerequisites(slug));
    }

    @GetMapping("/backlinks")
    @Operation(
            summary =
                    "Derive public relatedBy and requiredBy links; current document and every returned source must be PUBLIC")
    ResponseEntity<DocumentPrerequisiteService.Backlinks> backlinks(@PathVariable String slug) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.publicBacklinks(slug));
    }
}
