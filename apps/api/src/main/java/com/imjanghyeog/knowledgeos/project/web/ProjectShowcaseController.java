package com.imjanghyeog.knowledgeos.project.web;

import com.imjanghyeog.knowledgeos.project.application.ProjectShowcaseService;
import com.imjanghyeog.knowledgeos.project.domain.ProjectShowcase;

import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import java.util.UUID;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.PathVariable;

@RestController
@RequestMapping("/api/workspace/projects/{id}/showcase")
@io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "ownerSession")
public class ProjectShowcaseController {
    private final ProjectShowcaseService service;

    public ProjectShowcaseController(ProjectShowcaseService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<ProjectShowcase.Working> get(
            Authentication owner, @PathVariable UUID id) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.get(OwnerActor.id(owner), id));
    }

    @PutMapping
    public ResponseEntity<ProjectShowcase.Working> save(
            Authentication owner,
            @PathVariable UUID id,
            @RequestBody ProjectShowcase.Edit edit,
            HttpServletRequest request) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        service.save(
                                OwnerActor.id(owner),
                                id,
                                edit,
                                String.valueOf(
                                        request.getAttribute(
                                                CorrelationIdFilter.REQUEST_ATTRIBUTE))));
    }
}
