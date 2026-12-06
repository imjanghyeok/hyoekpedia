package com.imjanghyeog.knowledgeos.discovery.web;

import com.imjanghyeog.knowledgeos.discovery.persistence.PublicGalaxyQuery;
import io.swagger.v3.oas.annotations.Operation;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PublicGalaxyController {
    private final PublicGalaxyQuery query;

    public PublicGalaxyController(PublicGalaxyQuery query) {
        this.query = query;
    }

    @GetMapping("/api/public/knowledge-galaxies")
    @Operation(summary = "Discover connection-derived galaxies or one bounded public article graph")
    public ResponseEntity<PublicGalaxyQuery.Sky> read(
            @RequestParam(required = false) String galaxy,
            @RequestParam(defaultValue = "false") boolean overview,
            @RequestParam(required = false) String section) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(query.read(galaxy, overview, section));
    }
}
