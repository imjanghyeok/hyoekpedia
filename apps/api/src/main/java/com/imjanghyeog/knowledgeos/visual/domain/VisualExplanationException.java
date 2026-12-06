package com.imjanghyeog.knowledgeos.visual.domain;

public final class VisualExplanationException extends RuntimeException {

    private final VisualExplanationErrorCode code;

    public VisualExplanationException(VisualExplanationErrorCode code, String message) {
        super(message);
        this.code = code;
    }

    public VisualExplanationErrorCode code() {
        return code;
    }
}
