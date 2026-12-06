package com.imjanghyeog.knowledgeos.article.web;

import com.imjanghyeog.knowledgeos.article.application.DocumentPage;
import com.imjanghyeog.knowledgeos.article.application.PublicDictionaryQuery;
import io.swagger.v3.oas.annotations.Operation;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PublicDictionaryController {
    private final PublicDictionaryQuery query;

    public PublicDictionaryController(PublicDictionaryQuery query) {
        this.query = query;
    }

    @GetMapping("/api/public/dictionary")
    @Operation(
            summary =
                    "Find published Dictionary titles and explicit aliases; exact matches first; q at most 120 characters, no controls")
    ResponseEntity<DocumentPage<PublicDictionaryQuery.Match>> dictionary(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(query.dictionary(q, page, size));
    }

    @GetMapping("/api/public/terms/{tag}/documents")
    @Operation(
            summary =
                    "Read eligible Journal and Dictionary articles linked by a published tag; exact term titles first")
    ResponseEntity<DocumentPage<PublicDictionaryQuery.Match>> term(
            @PathVariable String tag,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(query.term(tag, page, size));
    }
}
