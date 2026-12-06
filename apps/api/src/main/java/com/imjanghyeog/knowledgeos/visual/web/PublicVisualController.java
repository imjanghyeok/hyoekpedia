package com.imjanghyeog.knowledgeos.visual.web;

import com.imjanghyeog.knowledgeos.visual.persistence.PublicVisualQuery;

import java.util.List;
import java.util.UUID;
import com.imjanghyeog.knowledgeos.visual.application.VisualProjectPage;
import com.imjanghyeog.knowledgeos.visual.web.VisualExportController;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.PublicVisual;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import com.imjanghyeog.knowledgeos.visual.application.SimulationTrace;
import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public")
public class PublicVisualController {
    private final PublicVisualQuery query;

    public PublicVisualController(PublicVisualQuery query) {
        this.query = query;
    }

    @GetMapping("/visuals")
    ResponseEntity<VisualProjectPage<PublicVisual>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok(query.list(page, size));
    }

    @GetMapping("/visuals/{slug}")
    ResponseEntity<PublicVisual> get(@PathVariable String slug) {
        return ok(query.get(slug));
    }

    @GetMapping(
            value = "/visuals/{slug}/snapshots/{snapshot}/scenes/{position}/export.svg",
            produces = "image/svg+xml")
    ResponseEntity<byte[]> svg(
            @PathVariable String slug, @PathVariable UUID snapshot, @PathVariable int position) {
        return VisualExportController.svg(query.svg(slug, snapshot, position));
    }

    @PostMapping("/visuals/{slug}/snapshots/{snapshot}/scenes/{position}/simulations/{index}/run")
    @io.swagger.v3.oas.annotations.Operation(
            summary = "Calculate bounded reader input using an eligible reviewed algorithm model")
    ResponseEntity<SimulationTrace> run(
            @PathVariable String slug,
            @PathVariable UUID snapshot,
            @PathVariable int position,
            @PathVariable int index,
            @RequestBody VisualSimulation.Input input) {
        return ok(query.run(slug, snapshot, position, index, input));
    }

    @GetMapping("/documents/{slug}/visuals")
    ResponseEntity<List<PublicVisual>> document(@PathVariable String slug) {
        return ok(query.document(slug));
    }

    private static <T> ResponseEntity<T> ok(T value) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header("X-Robots-Tag", "noindex")
                .body(value);
    }
}
