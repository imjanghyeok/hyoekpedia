package com.imjanghyeog.knowledgeos.visual.web;

import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import com.imjanghyeog.knowledgeos.visual.application.VisualChartRenderer;
import com.imjanghyeog.knowledgeos.visual.domain.VisualChart;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Private computation only; does not create a project, review, cache or publication. */
@RestController
@SecurityRequirement(name = "ownerSession")
public class VisualChartPreviewController {
    @PostMapping("/api/workspace/visual-chart-preview")
    @Operation(summary = "Calculate one bounded owner chart without saving or publishing it")
    public ResponseEntity<VisualChartRenderer.Result> preview(
            Authentication principal, @RequestBody VisualChart chart) {
        OwnerActor.id(principal);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(VisualChartRenderer.render(chart));
    }
}
