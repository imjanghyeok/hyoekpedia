package com.imjanghyeog.knowledgeos.visual.web;

import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import com.imjanghyeog.knowledgeos.visual.application.SimulationRenderer;
import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Private owner calculation only; original state and publication remain unchanged. */
@RestController
@SecurityRequirement(name = "ownerSession")
public class VisualSimulationPreviewController {
    @PostMapping("/api/workspace/visual-simulation-preview")
    @Operation(summary = "Calculate one bounded owner simulation without saving or publishing it")
    public ResponseEntity<SimulationRenderer.Preview> preview(
            Authentication principal, @RequestBody VisualSimulation definition) {
        OwnerActor.id(principal);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(SimulationRenderer.preview(definition));
    }
}
