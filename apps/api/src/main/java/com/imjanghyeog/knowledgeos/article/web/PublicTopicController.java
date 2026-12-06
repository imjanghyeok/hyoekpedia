package com.imjanghyeog.knowledgeos.article.web;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import com.imjanghyeog.knowledgeos.article.application.PublicTopicService;
import io.swagger.v3.oas.annotations.Operation;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public/topics")
public class PublicTopicController {
    private final PublicTopicService service;

    public PublicTopicController(PublicTopicService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "Read configured topics and distinct eligible PUBLIC snapshot counts")
    ResponseEntity<PublicTopicService.Catalogue> catalogue(
            @RequestParam(required = false) ArticleSection section) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(section == null ? service.catalogue() : service.catalogue(section));
    }

    @GetMapping("/{slug}/documents")
    @Operation(
            summary =
                    "Read an eligible PUBLIC page matching any published tag in a configured topic")
    ResponseEntity<PublicationApiModels.PublicPageResponse> list(
            @PathVariable String slug,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String tag,
            @RequestParam(required = false) ArticleSection section) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        PublicationApiModels.PublicPageResponse.from(
                                section == null
                                        ? service.list(slug, page, size, q, tag)
                                        : service.list(slug, page, size, q, tag, section)));
    }
}
