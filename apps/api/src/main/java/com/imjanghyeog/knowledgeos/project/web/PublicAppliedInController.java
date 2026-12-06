package com.imjanghyeog.knowledgeos.project.web;

import com.imjanghyeog.knowledgeos.project.application.PublicProjectModels;
import com.imjanghyeog.knowledgeos.project.persistence.PublicProjectQuery;

import java.util.List;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PublicAppliedInController {

    private final PublicProjectQuery query;

    public PublicAppliedInController(PublicProjectQuery query) {
        this.query = query;
    }

    @GetMapping("/api/public/documents/{slug}/projects")
    public ResponseEntity<List<PublicProjectModels.Summary>> get(@PathVariable String slug) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(query.appliedIn(slug));
    }
}
