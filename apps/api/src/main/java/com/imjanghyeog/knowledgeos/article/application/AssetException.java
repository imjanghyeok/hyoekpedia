package com.imjanghyeog.knowledgeos.article.application;

public final class AssetException extends RuntimeException {
    public enum Code {
        ASSET_NOT_FOUND,
        ASSET_INVALID_IMAGE,
        ASSET_LIMIT_EXCEEDED,
        ASSET_IN_USE,
        ASSET_REFERENCE_INVALID,
        ASSET_INVALID_REQUEST
    }

    private final Code code;

    public AssetException(Code code) {
        super(code.name());
        this.code = code;
    }

    public Code code() {
        return code;
    }
}
