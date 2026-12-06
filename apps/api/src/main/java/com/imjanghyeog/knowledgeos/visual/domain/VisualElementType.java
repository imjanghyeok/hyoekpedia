package com.imjanghyeog.knowledgeos.visual.domain;

public enum VisualElementType {
    TEXT,
    HEADLINE,
    ANNOTATION,
    SHAPE,
    BAND,
    CIRCLE,
    DECISION,
    SEMANTIC_NODE,
    BROWSER,
    SERVER,
    DATABASE,
    COOKIE;

    public boolean isTechnicalSymbol() {
        return this == BROWSER || this == SERVER || this == DATABASE || this == COOKIE;
    }
}
