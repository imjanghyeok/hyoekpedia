package com.imjanghyeog.knowledgeos.article.web;

import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.article.application.DocumentPrerequisiteService;
import com.imjanghyeog.knowledgeos.article.application.RelatedDocument;
import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workspace/documents/{id}/prerequisites")
@SecurityRequirement(name = "ownerSession")
public class DocumentPrerequisiteController {
    private final DocumentPrerequisiteService service;

    public DocumentPrerequisiteController(DocumentPrerequisiteService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "List working knowledge that must be read before this document")
    ResponseEntity<PrerequisiteResponse> get(Authentication owner, @PathVariable UUID id) {
        return response(service.get(OwnerActor.id(owner), id));
    }

    private ResponseEntity<PrerequisiteResponse> response(
            DocumentPrerequisiteService.PrerequisiteResult result) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        new PrerequisiteResponse(
                                DocumentApiModels.DocumentResponse.from(result.document()),
                                result.prerequisites()));
    }

    public record PrerequisiteResponse(
            DocumentApiModels.DocumentResponse document, List<RelatedDocument> prerequisites) {}
}
