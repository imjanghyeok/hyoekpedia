package com.imjanghyeog.knowledgeos.admin;

import com.imjanghyeog.knowledgeos.admin.application.OwnerIdentityPolicy;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;

public final class OwnerActor {

    private OwnerActor() {}

    public static String id(Authentication authentication) {
        if (authentication == null
                || !authentication.isAuthenticated()
                || authentication.getAuthorities().stream()
                        .noneMatch(
                                authority ->
                                        OwnerIdentityPolicy.OWNER_AUTHORITY.equals(
                                                authority.getAuthority()))
                || !authentication.getName().matches("[0-9]{1,32}")
                || authentication.getName().matches("0+")) {
            throw new AccessDeniedException("Owner authentication required");
        }
        return authentication.getName();
    }
}
