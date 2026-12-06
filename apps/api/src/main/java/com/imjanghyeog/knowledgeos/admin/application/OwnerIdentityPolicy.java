package com.imjanghyeog.knowledgeos.admin.application;

import com.imjanghyeog.knowledgeos.admin.config.IdentityProperties;

public final class OwnerIdentityPolicy {

    public static final String OWNER_AUTHORITY = "ROLE_OWNER";

    private final String ownerProviderId;

    public OwnerIdentityPolicy(IdentityProperties properties) {
        this.ownerProviderId = properties.ownerId();
    }

    public boolean isOwner(String providerId) {
        return ownerProviderId.equals(providerId);
    }
}
