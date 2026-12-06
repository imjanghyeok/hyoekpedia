package com.imjanghyeog.knowledgeos.visual.web;

import java.net.URI;
import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import com.imjanghyeog.knowledgeos.visual.web.VisualProjectApiModels.CreateRequest;
import com.imjanghyeog.knowledgeos.visual.web.VisualProjectApiModels.PageResponse;
import com.imjanghyeog.knowledgeos.visual.web.VisualProjectApiModels.ProjectResponse;
import com.imjanghyeog.knowledgeos.visual.web.VisualProjectApiModels.ScenePayload;
import com.imjanghyeog.knowledgeos.visual.web.VisualProjectApiModels.UpdateRequest;
import com.imjanghyeog.knowledgeos.visual.application.VisualProjectService;
import com.imjanghyeog.knowledgeos.visual.application.VisualProjectService.CreateVisualProject;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationException;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationProject;
import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/workspace/visual-projects")
@Tag(
        name = "Workspace visual projects",
        description = "Owner-only private structured visual authoring")
@SecurityRequirement(name = "ownerSession")
@ApiResponses({
    @ApiResponse(
            responseCode = "401",
            description = "AUTHENTICATION_REQUIRED",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    VisualProjectApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "403",
            description = "OWNER_ACCESS_REQUIRED or CSRF_TOKEN_INVALID",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    VisualProjectApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "400",
            description = "Visual project validation error or invalid request",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    VisualProjectApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "404",
            description = "PROJECT_NOT_FOUND",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    VisualProjectApiModels.ErrorResponse.class))),
    @ApiResponse(
            responseCode = "409",
            description = "STALE_PROJECT_REVISION",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    VisualProjectApiModels.ErrorResponse.class)))
})
public class VisualProjectWorkspaceController {

    private final VisualProjectService service;

    public VisualProjectWorkspaceController(VisualProjectService service) {
        this.service = service;
    }

    @PostMapping
    @Operation(summary = "Create a private visual project with a server-owned identity")
    @ApiResponse(
            responseCode = "201",
            description = "Private visual project and initial revision created")
    ResponseEntity<ProjectResponse> create(
            Authentication principal,
            @RequestBody CreateRequest request,
            HttpServletRequest servletRequest) {
        requireBody(request);
        ProjectResponse response =
                ProjectResponse.from(
                        service.create(
                                actorId(principal),
                                new CreateVisualProject(
                                        request.schemaVersion(), scenes(request.scenes())),
                                correlationId(servletRequest)));
        return ResponseEntity.created(URI.create("/api/workspace/visual-projects/" + response.id()))
                .cacheControl(CacheControl.noStore())
                .body(response);
    }

    @GetMapping
    @Operation(summary = "List owner visual project metadata without scene payloads")
    @ApiResponse(responseCode = "200", description = "Visual project page")
    ResponseEntity<PageResponse> list(
            Authentication principal,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        requirePage(page, size);
        return noStore(PageResponse.from(service.list(actorId(principal), page, size)));
    }

    @GetMapping("/{projectId}")
    @Operation(summary = "Read an owner private visual project")
    @ApiResponse(responseCode = "200", description = "Visual project detail with structured scenes")
    ResponseEntity<ProjectResponse> get(Authentication principal, @PathVariable UUID projectId) {
        return noStore(ProjectResponse.from(service.get(actorId(principal), projectId)));
    }

    @PutMapping("/{projectId}")
    @Operation(summary = "Replace a visual project payload at an expected revision")
    @ApiResponse(responseCode = "200", description = "Accepted visual project revision")
    ResponseEntity<ProjectResponse> update(
            Authentication principal,
            @PathVariable UUID projectId,
            @RequestBody UpdateRequest request,
            HttpServletRequest servletRequest) {
        requireBody(request);
        requireExpectedRevision(request.expectedRevisionNumber());
        VisualExplanationProject project =
                new VisualExplanationProject(
                        request.schemaVersion(), projectId, scenes(request.scenes()));
        return noStore(
                ProjectResponse.from(
                        service.update(
                                actorId(principal),
                                projectId,
                                request.expectedRevisionNumber(),
                                project,
                                request.changeReason(),
                                correlationId(servletRequest))));
    }

    private static List<VisualScene> scenes(List<ScenePayload> scenes) {
        return scenes == null ? null : scenes.stream().map(ScenePayload::toDomain).toList();
    }

    private static String actorId(Authentication principal) {
        return OwnerActor.id(principal);
    }

    private static String correlationId(HttpServletRequest request) {
        return String.valueOf(request.getAttribute(CorrelationIdFilter.REQUEST_ATTRIBUTE));
    }

    private static void requirePage(int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw failure("Page must be non-negative and size must be between 1 and 100");
        }
    }

    private static void requireExpectedRevision(int revisionNumber) {
        if (revisionNumber < 1) {
            throw failure("Expected revision number must be positive");
        }
    }

    private static void requireBody(Object body) {
        if (body == null) {
            throw failure("A JSON request body is required");
        }
    }

    private static VisualExplanationException failure(String message) {
        return new VisualExplanationException(
                VisualExplanationErrorCode.INVALID_STRUCTURE, message);
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
