package com.imjanghyeog.knowledgeos.article.web;

import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import com.imjanghyeog.knowledgeos.article.application.DocumentVisualService;
import com.imjanghyeog.knowledgeos.article.web.DocumentApiModels.DocumentResponse;
import com.imjanghyeog.knowledgeos.visual.VisualOutputSummary;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
@SecurityRequirement(name = "ownerSession")
public class ArticleVisualController {
    private final DocumentVisualService visuals;

    public ArticleVisualController(DocumentVisualService visuals) {
        this.visuals = visuals;
    }

    @GetMapping("/api/workspace/documents/{id}/visuals")
    ResponseEntity<LinksResponse> links(Authentication owner, @PathVariable UUID id) {
        var links = visuals.get(OwnerActor.id(owner), id);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new LinksResponse(DocumentResponse.from(links.document()), links.visuals()));
    }

    @Schema(name = "DocumentVisualLinksResponse")
    public record LinksResponse(DocumentResponse document, List<VisualOutputSummary> visuals) {}
}
