package com.imjanghyeog.knowledgeos.article.web;

import com.imjanghyeog.knowledgeos.article.application.DocumentPage;
import com.imjanghyeog.knowledgeos.article.application.PublicTermService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PublicTermController {
    private final PublicTermService service;

    public PublicTermController(PublicTermService service) {
        this.service = service;
    }

    @GetMapping("/api/public/terms")
    @Operation(
            summary = "Read eligible published keywords with explicit aliases; no concept bodies")
    ResponseEntity<DocumentPage<PublicTermService.Term>> list(
            @RequestParam(required = false) String letter,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "60") int size,
            @Parameter(
                            description =
                                    "Optional keyword in eligible term names, normalized tags and aliases; at most 120 characters after stripping; no control characters")
                    @RequestParam(required = false)
                    String q) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.list(letter, page, size, q));
    }
}
