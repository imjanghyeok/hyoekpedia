package com.imjanghyeog.knowledgeos.article.web;

import java.util.UUID;

import com.imjanghyeog.knowledgeos.article.application.ConnectionAnalysisService;

import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@SecurityRequirement(name = "ownerSession")
public class ConnectionAnalysisController {
    private final ConnectionAnalysisService service;

    public ConnectionAnalysisController(ConnectionAnalysisService service) {
        this.service = service;
    }

    @GetMapping("/api/workspace/documents/{id}/connection-analysis")
    @Operation(summary = "Read private working/published connection analysis status and evidence")
    ResponseEntity<ConnectionAnalysisService.Analysis> status(
            Authentication owner, @PathVariable UUID id) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.status(OwnerActor.id(owner), id));
    }

    @PostMapping("/api/workspace/documents/{id}/connection-analysis/retry")
    @Operation(summary = "Requeue deterministic connections; preserve manual edits and suppression")
    ResponseEntity<ConnectionAnalysisService.Analysis> retry(
            Authentication owner, @PathVariable UUID id) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.retry(OwnerActor.id(owner), id));
    }

    @PostMapping("/api/workspace/connections/backfill")
    @Operation(
            summary =
                    "Explicitly queue current working/public snapshots without republishing articles")
    ResponseEntity<Void> backfill(Authentication owner) {
        service.backfill(OwnerActor.id(owner));
        return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).build();
    }
}
