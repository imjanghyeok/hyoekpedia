package com.imjanghyeog.knowledgeos.article.application;

public final class ContentException extends RuntimeException {

    private final ContentErrorCode code;

    public ContentException(ContentErrorCode code, String message) {
        super(message);
        this.code = code;
    }

    public ContentErrorCode code() {
        return code;
    }
}
