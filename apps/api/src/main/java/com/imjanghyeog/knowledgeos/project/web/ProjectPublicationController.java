package com.imjanghyeog.knowledgeos.project.web;

import com.imjanghyeog.knowledgeos.project.application.ProjectPublicationService;
import com.imjanghyeog.knowledgeos.project.application.ProjectModels;

import java.util.UUID;

import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import com.imjanghyeog.knowledgeos.project.application.PublicProjectModels.Preview;
import com.imjanghyeog.knowledgeos.project.application.PublicProjectModels.Publish;
import com.imjanghyeog.knowledgeos.project.application.PublicProjectModels.State;
import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@SecurityRequirement(name = "ownerSession")
@RequestMapping("/api/workspace/projects/{id}")
public class ProjectPublicationController {

    private final ProjectPublicationService service;

    public ProjectPublicationController(ProjectPublicationService service) {
        this.service = service;
    }

    @GetMapping("/publication-preview")
    public ResponseEntity<Preview> preview(Authentication owner, @PathVariable UUID id) {
        return ok(service.preview(OwnerActor.id(owner), id));
    }

    @GetMapping("/publication")
    public ResponseEntity<State> state(Authentication owner, @PathVariable UUID id) {
        return ok(service.state(OwnerActor.id(owner), id));
    }

    @PostMapping("/publish")
    public ResponseEntity<State> publish(
            Authentication owner,
            @PathVariable UUID id,
            @RequestBody Publish input,
            HttpServletRequest request) {
        return ok(service.publish(OwnerActor.id(owner), id, input, correlation(request)));
    }

    @PostMapping("/unpublish")
    public ResponseEntity<State> unpublish(
            Authentication owner,
            @PathVariable UUID id,
            @RequestBody ProjectModels.Command input,
            HttpServletRequest request) {
        return ok(
                service.unpublish(
                        OwnerActor.id(owner),
                        id,
                        input == null ? null : input.expectedRevisionNumber(),
                        correlation(request)));
    }

    private static String correlation(HttpServletRequest request) {
        return String.valueOf(request.getAttribute(CorrelationIdFilter.REQUEST_ATTRIBUTE));
    }

    private static <T> ResponseEntity<T> ok(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
