package com.imjanghyeog.knowledgeos.project.web;

import com.imjanghyeog.knowledgeos.project.application.ProjectService;

import java.net.URI;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import com.imjanghyeog.knowledgeos.project.application.ProjectModels.Command;
import com.imjanghyeog.knowledgeos.project.application.ProjectModels.Edit;
import com.imjanghyeog.knowledgeos.project.application.ProjectModels.Page;
import com.imjanghyeog.knowledgeos.project.application.ProjectModels.Project;
import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "ownerSession")
@RestController
@RequestMapping("/api/workspace/projects")
public class ProjectController {

    private final ProjectService service;

    public ProjectController(ProjectService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<Page> list(
            Authentication owner,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok(service.list(OwnerActor.id(owner), page, size));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Project> get(Authentication owner, @PathVariable UUID id) {
        return ok(service.get(OwnerActor.id(owner), id));
    }

    @PostMapping
    public ResponseEntity<Project> create(
            Authentication owner, @RequestBody Edit input, HttpServletRequest request) {
        Project project = service.create(OwnerActor.id(owner), input, correlation(request));
        return ResponseEntity.created(URI.create("/api/workspace/projects/" + project.id()))
                .cacheControl(CacheControl.noStore())
                .body(project);
    }

    @PutMapping("/{id}")
    public ResponseEntity<Project> update(
            Authentication owner,
            @PathVariable UUID id,
            @RequestBody Edit input,
            HttpServletRequest request) {
        return ok(service.update(OwnerActor.id(owner), id, input, correlation(request)));
    }

    @PostMapping("/{id}/archive")
    public ResponseEntity<Project> archive(
            Authentication owner,
            @PathVariable UUID id,
            @RequestBody Command input,
            HttpServletRequest request) {
        return ok(
                service.archive(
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
