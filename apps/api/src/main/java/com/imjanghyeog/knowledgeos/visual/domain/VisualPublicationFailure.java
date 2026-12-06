package com.imjanghyeog.knowledgeos.visual.domain;

public class VisualPublicationFailure extends RuntimeException {
    private final String code;
    private final int status;

    public VisualPublicationFailure(String code, int status) {
        super(code);
        this.code = code;
        this.status = status;
    }

    public String code() {
        return code;
    }

    public int status() {
        return status;
    }

    public static VisualPublicationFailure invalid() {
        return new VisualPublicationFailure("VISUAL_PUBLICATION_INVALID", 400);
    }

    public static VisualPublicationFailure missing() {
        return new VisualPublicationFailure("VISUAL_PUBLICATION_NOT_FOUND", 404);
    }

    public static VisualPublicationFailure stale() {
        return new VisualPublicationFailure("STALE_VISUAL_PUBLICATION", 409);
    }
}
