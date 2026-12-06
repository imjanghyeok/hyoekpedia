package com.imjanghyeog.knowledgeos.article.web;

import java.util.List;

import com.imjanghyeog.knowledgeos.article.application.DocumentTag;
import com.imjanghyeog.knowledgeos.article.application.DocumentTagService;
import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class OwnerTagCatalogueController {
    private final DocumentTagService service;

    public OwnerTagCatalogueController(DocumentTagService service) {
        this.service = service;
    }

    @GetMapping("/api/workspace/tags")
    @SecurityRequirement(name = "ownerSession")
    @Operation(
            summary = "Read the owner's working classification names, excluding archived documents")
    public ResponseEntity<List<DocumentTag>> catalogue(Authentication owner) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.ownerCatalogue(OwnerActor.id(owner)));
    }
}
