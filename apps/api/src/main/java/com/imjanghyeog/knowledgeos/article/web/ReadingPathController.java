package com.imjanghyeog.knowledgeos.article.web;

import com.imjanghyeog.knowledgeos.article.application.ReadingPathService;

import com.imjanghyeog.knowledgeos.article.persistence.PublicReadingPathQuery;

import java.net.URI;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.servlet.http.HttpServletRequest;
import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathModels.Command;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathModels.Edit;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathModels.Page;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathModels.PublicPath;
import com.imjanghyeog.knowledgeos.article.application.ReadingPathModels.WorkspacePath;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ReadingPathController {
    private final ReadingPathService service;
    private final PublicReadingPathQuery publicQuery;

    public ReadingPathController(ReadingPathService service, PublicReadingPathQuery publicQuery) {
        this.service = service;
        this.publicQuery = publicQuery;
    }

    @SecurityRequirement(name = "ownerSession")
    @GetMapping("/api/workspace/reading-paths")
    public ResponseEntity<Page<WorkspacePath>> list(
            Authentication owner,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok(service.list(OwnerActor.id(owner), page, size));
    }

    @SecurityRequirement(name = "ownerSession")
    @PostMapping("/api/workspace/reading-paths")
    public ResponseEntity<WorkspacePath> create(
            Authentication owner, @RequestBody Edit edit, HttpServletRequest request) {
        WorkspacePath result = service.create(OwnerActor.id(owner), edit);
        return ResponseEntity.created(URI.create("/api/workspace/reading-paths/" + result.id()))
                .cacheControl(CacheControl.noStore())
                .body(result);
    }

    @SecurityRequirement(name = "ownerSession")
    @GetMapping("/api/workspace/reading-paths/{id}")
    public ResponseEntity<WorkspacePath> get(Authentication owner, @PathVariable UUID id) {
        return ok(service.get(OwnerActor.id(owner), id));
    }

    @SecurityRequirement(name = "ownerSession")
    @PutMapping("/api/workspace/reading-paths/{id}")
    public ResponseEntity<WorkspacePath> update(
            Authentication owner, @PathVariable UUID id, @RequestBody Edit edit) {
        return ok(service.update(OwnerActor.id(owner), id, edit));
    }

    @SecurityRequirement(name = "ownerSession")
    @PostMapping("/api/workspace/reading-paths/{id}/archive")
    public ResponseEntity<WorkspacePath> archive(
            Authentication owner, @PathVariable UUID id, @RequestBody Command input) {
        return ok(service.archive(OwnerActor.id(owner), id, input));
    }

    @GetMapping("/api/public/reading-paths")
    public ResponseEntity<Page<PublicPath>> publicList(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok(publicQuery.list(page, size));
    }

    @GetMapping("/api/public/reading-paths/{slug}")
    public ResponseEntity<PublicPath> publicGet(@PathVariable String slug) {
        return ok(publicQuery.get(slug));
    }

    @GetMapping("/api/public/documents/{slug}/reading-paths")
    public ResponseEntity<List<PublicPath>> context(@PathVariable String slug) {
        return ok(publicQuery.forDocument(slug));
    }

    private static <T> ResponseEntity<T> ok(T value) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value);
    }
}
