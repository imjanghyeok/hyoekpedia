package com.imjanghyeog.knowledgeos.visual.domain;

public record VisualElement(
        String id,
        VisualElementType type,
        String content,
        int x,
        int y,
        int width,
        int height,
        int layer,
        boolean locked,
        boolean hidden,
        String explanation) {

    public VisualElement(
            String id,
            VisualElementType type,
            String content,
            int x,
            int y,
            int width,
            int height,
            int layer,
            boolean locked,
            boolean hidden) {
        this(id, type, content, x, y, width, height, layer, locked, hidden, null);
    }

    public VisualElement {
        VisualText.validate(explanation, 500);
    }
}
