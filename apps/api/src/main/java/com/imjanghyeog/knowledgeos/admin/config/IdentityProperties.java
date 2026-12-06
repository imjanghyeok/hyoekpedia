package com.imjanghyeog.knowledgeos.admin.config;

import java.net.URI;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("knowledge-os.identity")
public record IdentityProperties(String ownerId, URI applicationBaseUrl, String ownerPasswordHash) {

    public IdentityProperties {
        ownerId = requireText(ownerId, "knowledge-os.identity.owner-id");
        if (!ownerId.matches("[0-9]{1,32}") || ownerId.matches("0+")) {
            throw new IllegalArgumentException(
                    "knowledge-os.identity.owner-id must be a positive numeric ID containing 1 to 32 digits");
        }
        applicationBaseUrl =
                requireOriginUri(applicationBaseUrl, "knowledge-os.identity.application-base-url");
        if (ownerPasswordHash == null
                || !ownerPasswordHash.matches("\\$2[aby]\\$(12|13|14|15|16)\\$[./A-Za-z0-9]{53}")) {
            throw new IllegalArgumentException(
                    "knowledge-os.identity.owner-password-hash requires BCrypt cost 12 to 16");
        }
    }

    public URI frontendUri(String path) {
        if (path == null || !path.startsWith("/")) {
            throw new IllegalArgumentException("Frontend path must start with '/'");
        }
        return applicationBaseUrl.resolve(path);
    }

    @Override
    public String toString() {
        return "IdentityProperties[ownerId="
                + ownerId
                + ", applicationBaseUrl="
                + applicationBaseUrl
                + ", ownerPasswordHash=REDACTED]";
    }

    private static String requireText(String value, String propertyName) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(propertyName + " must be configured");
        }
        return value.trim();
    }

    private static URI requireHttpUri(URI value, String propertyName) {
        if (value == null
                || value.getHost() == null
                || value.getUserInfo() != null
                || value.getQuery() != null
                || value.getFragment() != null
                || !("http".equals(value.getScheme()) || "https".equals(value.getScheme()))) {
            throw new IllegalArgumentException(propertyName + " must be an absolute HTTP(S) URI");
        }
        return value;
    }

    private static URI requireOriginUri(URI value, String propertyName) {
        URI httpUri = requireHttpUri(value, propertyName);
        String path = httpUri.getPath();
        if (path != null && !path.isEmpty() && !"/".equals(path)) {
            throw new IllegalArgumentException(
                    propertyName + " must contain only an HTTP(S) origin without a path");
        }
        return URI.create(httpUri.getScheme() + "://" + httpUri.getRawAuthority());
    }
}
