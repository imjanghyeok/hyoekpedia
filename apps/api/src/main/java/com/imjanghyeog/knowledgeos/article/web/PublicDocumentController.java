package com.imjanghyeog.knowledgeos.article.web;

import com.imjanghyeog.knowledgeos.article.domain.ArticleSection;
import com.imjanghyeog.knowledgeos.article.application.ContentErrorCode;
import com.imjanghyeog.knowledgeos.article.application.ContentException;
import com.imjanghyeog.knowledgeos.article.web.PublicationApiModels.PublicDocumentResponse;
import com.imjanghyeog.knowledgeos.article.web.PublicationApiModels.PublicPageResponse;
import com.imjanghyeog.knowledgeos.article.application.PublicationService;
import com.imjanghyeog.knowledgeos.article.application.PublicDocumentOrder;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public/documents")
@Tag(name = "Public knowledge", description = "Anonymous positively filtered knowledge projections")
public class PublicDocumentController {

    private static final CacheControl PUBLIC_REVALIDATE =
            CacheControl.noCache().mustRevalidate().cachePublic();

    private final PublicationService service;

    public PublicDocumentController(PublicationService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "List or search only published PUBLIC knowledge documents")
    @ApiResponse(responseCode = "200", description = "Public knowledge page")
    @ApiResponse(
            responseCode = "400",
            description = "PUBLICATION_VALIDATION_FAILED",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    PublicationApiModels.ErrorResponse.class)))
    ResponseEntity<PublicPageResponse> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @Parameter(
                            description =
                                    "Optional case-insensitive literal substring in the current published title or Markdown body only. "
                                            + "Trim leading/trailing ASCII whitespace; empty means the unfiltered public list. "
                                            + "Maximum 200 UTF-16 code units after trimming; embedded NUL is rejected. "
                                            + "%, _ and backslash are literal.")
                    @RequestParam(required = false)
                    String q,
            @Parameter(description = "Optional normalized flat tag; combined with q using AND")
                    @RequestParam(required = false)
                    String tag,
            @RequestParam(required = false) ArticleSection section,
            @Parameter(
                            description =
                                    "PUBLISHED keeps original publication ordering; UPDATED uses only the published snapshot timestamp")
                    @RequestParam(defaultValue = "PUBLISHED")
                    PublicDocumentOrder order) {
        requirePage(page, size);
        return publicResponse(
                PublicPageResponse.from(service.listPublic(page, size, q, tag, section, order)));
    }

    @GetMapping("/{slug}")
    @Operation(summary = "Read a published PUBLIC document by stable slug")
    @ApiResponse(responseCode = "200", description = "Rendered public knowledge document")
    @ApiResponse(
            responseCode = "404",
            description = "PUBLIC_DOCUMENT_NOT_FOUND",
            content =
                    @Content(
                            schema =
                                    @Schema(
                                            implementation =
                                                    PublicationApiModels.ErrorResponse.class)))
    ResponseEntity<PublicDocumentResponse> get(@PathVariable String slug) {
        return publicResponse(PublicDocumentResponse.from(service.getPublic(slug)));
    }

    private static void requirePage(int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ContentException(
                    ContentErrorCode.PUBLICATION_VALIDATION_FAILED,
                    "Page must be non-negative and size must be between 1 and 100");
        }
    }

    private static <T> ResponseEntity<T> publicResponse(T body) {
        return ResponseEntity.ok().cacheControl(PUBLIC_REVALIDATE).body(body);
    }
}
