package com.imjanghyeog.knowledgeos.visual.web;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import com.imjanghyeog.knowledgeos.visual.application.SafeVisualSvgRenderer;
import com.imjanghyeog.knowledgeos.visual.application.VisualProjectService;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestParam;
import com.imjanghyeog.knowledgeos.visual.application.SafeVisualLayout;
import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;

@RestController
@SecurityRequirement(name = "ownerSession")
public class VisualExportController {
    private final VisualProjectService projects;
    private final SafeVisualSvgRenderer renderer;

    public VisualExportController(VisualProjectService projects, SafeVisualSvgRenderer renderer) {
        this.projects = projects;
        this.renderer = renderer;
    }

    @GetMapping(
            value =
                    "/api/workspace/visual-projects/{id}/revisions/{revision}/scenes/{sceneIndex}/export.svg",
            produces = "image/svg+xml")
    @Operation(
            summary =
                    "Render one scene of an owned saved revision with the versioned safe reference renderer; does not approve or publish")
    @ApiResponse(
            responseCode = "400",
            description = "INVALID_STRUCTURE: export size, geometry or text layout limits")
    @ApiResponse(responseCode = "401", description = "AUTHENTICATION_REQUIRED")
    @ApiResponse(responseCode = "404", description = "PROJECT_NOT_FOUND")
    ResponseEntity<byte[]> export(
            Authentication owner,
            @PathVariable UUID id,
            @PathVariable int revision,
            @Parameter(
                            description =
                                    "Zero-based position in the saved revision scenes; never the private scene ID")
                    @PathVariable
                    int sceneIndex) {
        var scenes = projects.getRevision(OwnerActor.id(owner), id, revision).project().scenes();
        if (sceneIndex < 0 || sceneIndex >= scenes.size()) {
            throw new VisualExplanationException(
                    VisualExplanationErrorCode.PROJECT_NOT_FOUND, "Scene not found");
        }
        return svg(renderer.render(scenes.get(sceneIndex)));
    }

    public record FramePlan(
            String rendererVersion,
            long durationMillis,
            int width,
            int height,
            int contentHeight) {}

    @GetMapping(
            "/api/workspace/visual-projects/{id}/revisions/{revision}/scenes/{sceneIndex}/frame-plan")
    @Operation(summary = "Read bounded frame dimensions and duration of an owned saved revision")
    ResponseEntity<FramePlan> framePlan(
            Authentication owner,
            @PathVariable UUID id,
            @PathVariable int revision,
            @PathVariable int sceneIndex) {
        var scene = savedScene(owner, id, revision, sceneIndex);
        // Reject an unrenderable saved scene before a client starts a codec job.
        renderer.renderFrame(scene, 0);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        new FramePlan(
                                SafeVisualSvgRenderer.FRAME_VERSION,
                                scene.durationMillis(),
                                1080,
                                1920,
                                SafeVisualLayout.contentHeight(scene)));
    }

    @GetMapping(
            value =
                    "/api/workspace/visual-projects/{id}/revisions/{revision}/scenes/{sceneIndex}/frame.svg",
            produces = "image/svg+xml")
    @Operation(
            summary =
                    "Render an owned saved revision at an explicit bounded integer timeline time; does not execute code or publish")
    @ApiResponse(
            responseCode = "400",
            description = "INVALID_STRUCTURE: timestamp or output bounds")
    @ApiResponse(responseCode = "401", description = "AUTHENTICATION_REQUIRED")
    @ApiResponse(responseCode = "404", description = "PROJECT_NOT_FOUND")
    ResponseEntity<byte[]> frame(
            Authentication owner,
            @PathVariable UUID id,
            @PathVariable int revision,
            @PathVariable int sceneIndex,
            @RequestParam long timeMillis) {
        return svg(renderer.renderFrame(savedScene(owner, id, revision, sceneIndex), timeMillis));
    }

    private VisualScene savedScene(Authentication owner, UUID id, int revision, int sceneIndex) {
        var scenes = projects.getRevision(OwnerActor.id(owner), id, revision).project().scenes();
        if (sceneIndex < 0 || sceneIndex >= scenes.size()) {
            throw new VisualExplanationException(
                    VisualExplanationErrorCode.PROJECT_NOT_FOUND, "Scene not found");
        }
        return scenes.get(sceneIndex);
    }

    public static ResponseEntity<byte[]> svg(String body) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(MediaType.parseMediaType("image/svg+xml;charset=UTF-8"))
                .header("X-Content-Type-Options", "nosniff")
                .header("X-Robots-Tag", "noindex")
                .header("Content-Disposition", "inline; filename=\"visual-scene.svg\"")
                .header(
                        "Content-Security-Policy",
                        "default-src 'none'; script-src 'none'; style-src 'none'; img-src 'none'; font-src 'none'; sandbox")
                .body(body.getBytes(StandardCharsets.UTF_8));
    }
}
