package com.imjanghyeog.knowledgeos.admin.application;

import java.io.Serializable;
import java.nio.charset.StandardCharsets;
import java.security.Principal;
import java.util.List;

import com.imjanghyeog.knowledgeos.admin.config.IdentityProperties;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.password.PasswordEncoder;

public final class LocalOwnerAuthenticationProvider implements AuthenticationProvider {

    private final IdentityProperties properties;
    private final PasswordEncoder encoder;

    public LocalOwnerAuthenticationProvider(
            IdentityProperties properties, PasswordEncoder encoder) {
        this.properties = properties;
        this.encoder = encoder;
    }

    @Override
    public Authentication authenticate(Authentication authentication) {
        String password = authentication.getCredentials() instanceof String value ? value : "";
        boolean validLength =
                password.length() >= 16
                        && password.length() <= 72
                        && password.getBytes(StandardCharsets.UTF_8).length <= 72;
        boolean matches =
                encoder.matches(
                        validLength ? password : "invalid-length-dummy",
                        properties.ownerPasswordHash());
        if (!validLength || !matches || !"owner".equals(authentication.getName())) {
            throw new BadCredentialsException("Owner login failed");
        }
        return UsernamePasswordAuthenticationToken.authenticated(
                new OwnerPrincipal(properties.ownerId()),
                null,
                List.of(new SimpleGrantedAuthority(OwnerIdentityPolicy.OWNER_AUTHORITY)));
    }

    @Override
    public boolean supports(Class<?> authentication) {
        return UsernamePasswordAuthenticationToken.class.isAssignableFrom(authentication);
    }

    private record OwnerPrincipal(String name) implements Principal, Serializable {
        @Override
        public String getName() {
            return name;
        }
    }
}
