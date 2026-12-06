package com.imjanghyeog.knowledgeos.visual.domain;

import java.util.HashSet;
import java.util.List;

public record VisualGroup(
        String id,
        @io.swagger.v3.oas.annotations.media.Schema(maxLength = 100, nullable = true) String label,
        @io.swagger.v3.oas.annotations.media.ArraySchema(minItems = 1, maxItems = 100)
                List<String> elementIds,
        boolean locked,
        boolean hidden) {
    @com.fasterxml.jackson.annotation.JsonAnySetter
    public void rejectUnexpectedField(String field, Object value) {
        throw new IllegalArgumentException("Unexpected group field");
    }

    public VisualGroup {
        VisualText.validate(label, 100);
        if (elementIds == null
                || elementIds.isEmpty()
                || elementIds.size() > 100
                || elementIds.stream().anyMatch(java.util.Objects::isNull)
                || new HashSet<>(elementIds).size() != elementIds.size()) {
            throw new VisualExplanationException(
                    VisualExplanationErrorCode.INVALID_STRUCTURE,
                    "Group requires distinct bounded element members");
        }
        elementIds = List.copyOf(elementIds);
    }
}
