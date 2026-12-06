package com.imjanghyeog.knowledgeos.visual.domain;

public record VisualConnection(String id, String fromElementId, String toElementId, String label) {
    public VisualConnection(String id, String fromElementId, String toElementId) {
        this(id, fromElementId, toElementId, null);
    }

    public VisualConnection {
        VisualText.validate(label, 80);
    }
}
