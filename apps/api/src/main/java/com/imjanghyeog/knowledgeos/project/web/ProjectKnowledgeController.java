package com.imjanghyeog.knowledgeos.project.web;

import com.imjanghyeog.knowledgeos.project.application.ProjectKnowledgeService;

import java.util.UUID;

import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import com.imjanghyeog.knowledgeos.project.application.ProjectKnowledgeModels.Edit;
import com.imjanghyeog.knowledgeos.project.application.ProjectKnowledgeModels.Links;
import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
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
@SecurityRequirement(name = "ownerSession")
@RequestMapping("/api/workspace/projects/{id}/knowledge")
public class ProjectKnowledgeController {

    private final ProjectKnowledgeService service;

    public ProjectKnowledgeController(ProjectKnowledgeService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<Links> get(Authentication owner, @PathVariable UUID id) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.get(OwnerActor.id(owner), id));
    }

    @PutMapping
    public ResponseEntity<Links> replace(
            Authentication owner,
            @PathVariable UUID id,
            @RequestBody Edit input,
            HttpServletRequest request) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        service.replace(
                                OwnerActor.id(owner),
                                id,
                                input,
                                String.valueOf(
                                        request.getAttribute(
                                                CorrelationIdFilter.REQUEST_ATTRIBUTE))));
    }
}
