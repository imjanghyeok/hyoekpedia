package com.imjanghyeog.knowledgeos.visual.web;

import com.imjanghyeog.knowledgeos.visual.persistence.PublicVisualQuery;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationService;

import java.util.List;
import java.util.UUID;
import com.imjanghyeog.knowledgeos.visual.application.VisualProjectPage;
import com.imjanghyeog.knowledgeos.admin.OwnerActor;
import com.imjanghyeog.knowledgeos.shared.web.CorrelationIdFilter;
import com.imjanghyeog.knowledgeos.visual.web.VisualExportController;
import com.imjanghyeog.knowledgeos.visual.VisualOutputSummary;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.PublishRequest;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.ReviewRequest;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.ReviewView;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.RevisionRequest;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.State;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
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

@RestController
@RequestMapping("/api/workspace")
@SecurityRequirement(name = "ownerSession")
public class VisualPublicationController {
    private final VisualPublicationService service;
    private final PublicVisualQuery query;

    public VisualPublicationController(VisualPublicationService service, PublicVisualQuery query) {
        this.service = service;
        this.query = query;
    }

    @GetMapping("/visual-projects/{id}/publication")
    ResponseEntity<State> state(Authentication owner, @PathVariable UUID id) {
        return ok(service.state(OwnerActor.id(owner), id));
    }

    @PostMapping("/visual-projects/{id}/publication/review")
    ResponseEntity<ReviewView> review(
            Authentication owner,
            @PathVariable UUID id,
            @RequestBody ReviewRequest input,
            HttpServletRequest request) {
        return ok(service.review(OwnerActor.id(owner), id, input, correlation(request)));
    }

    @GetMapping(
            value =
                    "/visual-projects/{id}/publication/reviews/{review}/scenes/{position}/export.svg",
            produces = "image/svg+xml")
    ResponseEntity<byte[]> reviewSvg(
            Authentication owner,
            @PathVariable UUID id,
            @PathVariable UUID review,
            @PathVariable int position) {
        return VisualExportController.svg(
                service.reviewSvg(OwnerActor.id(owner), id, review, position));
    }

    @PostMapping("/visual-projects/{id}/publication/publish")
    ResponseEntity<State> publish(
            Authentication owner,
            @PathVariable UUID id,
            @RequestBody PublishRequest input,
            HttpServletRequest request) {
        return ok(service.publish(OwnerActor.id(owner), id, input, correlation(request)));
    }

    @PostMapping("/visual-projects/{id}/publication/unpublish")
    ResponseEntity<State> unpublish(
            Authentication owner,
            @PathVariable UUID id,
            @RequestBody RevisionRequest input,
            HttpServletRequest request) {
        return ok(
                service.unpublish(
                        OwnerActor.id(owner),
                        id,
                        input.expectedPublicationRevisionNumber(),
                        correlation(request)));
    }

    @GetMapping("/visual-publications/candidates")
    ResponseEntity<VisualProjectPage<VisualOutputSummary>> candidates(
            Authentication owner,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok(query.candidates(OwnerActor.id(owner), page, size));
    }

    private static String correlation(HttpServletRequest request) {
        return String.valueOf(request.getAttribute(CorrelationIdFilter.REQUEST_ATTRIBUTE));
    }

    private static <T> ResponseEntity<T> ok(T value) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value);
    }
}
