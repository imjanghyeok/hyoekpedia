package com.imjanghyeog.knowledgeos.discovery.web;

import com.imjanghyeog.knowledgeos.discovery.persistence.PublicKnowledgeGraphQuery;
import com.imjanghyeog.knowledgeos.discovery.domain.GraphFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Public knowledge")
public class PublicKnowledgeGraphController {
    private final PublicKnowledgeGraphQuery query;

    public PublicKnowledgeGraphController(PublicKnowledgeGraphQuery query) {
        this.query = query;
    }

    @GetMapping("/api/public/knowledge-graph")
    @Operation(
            summary =
                    "Discover a bounded page of currently PUBLIC knowledge and its published internal connections")
    public ResponseEntity<PublicKnowledgeGraphQuery.Graph> read(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(required = false) String section,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(query.read(page, GraphFilter.parse(section, from, to)));
    }
}
