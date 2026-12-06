package com.imjanghyeog.knowledgeos.project.web;

import com.imjanghyeog.knowledgeos.project.domain.ProjectFailure;
import com.imjanghyeog.knowledgeos.project.application.PublicProjectModels;
import com.imjanghyeog.knowledgeos.project.persistence.PublicProjectQuery;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public/projects")
public class PublicProjectController {

    private final PublicProjectQuery query;

    public PublicProjectController(PublicProjectQuery query) {
        this.query = query;
    }

    @GetMapping
    public ResponseEntity<PublicProjectModels.Page> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(query.list(page, size));
    }

    @GetMapping("/{slug}/cover")
    public ResponseEntity<org.springframework.core.io.Resource> cover(@PathVariable String slug) {
        var content = query.get(slug).showcase();
        if (content == null || content.image() == null)
            throw new ProjectFailure(404, "PUBLIC_PROJECT_NOT_FOUND");
        var resource =
                new org.springframework.core.io.ClassPathResource(
                        "project-covers/" + content.image());
        if (!resource.exists()) throw new ProjectFailure(404, "PUBLIC_PROJECT_NOT_FOUND");
        var type =
                content.image().endsWith(".png")
                        ? org.springframework.http.MediaType.IMAGE_PNG
                        : org.springframework.http.MediaType.IMAGE_JPEG;
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .contentType(type)
                .body(resource);
    }

    @GetMapping("/{slug}")
    public ResponseEntity<PublicProjectModels.Project> get(@PathVariable String slug) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(query.get(slug));
    }
}
