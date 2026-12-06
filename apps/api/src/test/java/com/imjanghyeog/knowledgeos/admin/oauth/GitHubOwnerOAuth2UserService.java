package com.imjanghyeog.knowledgeos.admin.oauth;

import java.util.HashSet;
import java.util.Set;

import com.imjanghyeog.knowledgeos.admin.application.OwnerIdentityPolicy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserService;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.oauth2.core.user.OAuth2User;

public final class GitHubOwnerOAuth2UserService
        implements OAuth2UserService<OAuth2UserRequest, OAuth2User> {

    public static final String OWNER_NOT_ALLOWED = "owner_not_allowed";
    public static final String PROVIDER_ID_MISSING = "provider_id_missing";

    private static final Logger log = LoggerFactory.getLogger(GitHubOwnerOAuth2UserService.class);

    private final OAuth2UserService<OAuth2UserRequest, OAuth2User> delegate;
    private final OwnerIdentityPolicy ownerIdentityPolicy;

    public GitHubOwnerOAuth2UserService(
            OAuth2UserService<OAuth2UserRequest, OAuth2User> delegate,
            OwnerIdentityPolicy ownerIdentityPolicy) {
        this.delegate = delegate;
        this.ownerIdentityPolicy = ownerIdentityPolicy;
    }

    @Override
    public OAuth2User loadUser(OAuth2UserRequest userRequest) throws OAuth2AuthenticationException {
        OAuth2User githubUser = delegate.loadUser(userRequest);
        String providerId = providerId(githubUser.getAttribute("id"));

        if (providerId == null) {
            log.warn(
                    "identity.oauth outcome=rejected provider=github reason={}",
                    PROVIDER_ID_MISSING);
            throw authenticationFailure(PROVIDER_ID_MISSING);
        }
        if (!ownerIdentityPolicy.isOwner(providerId)) {
            log.warn(
                    "identity.oauth outcome=rejected provider=github providerId={} reason={}",
                    providerId,
                    OWNER_NOT_ALLOWED);
            throw authenticationFailure(OWNER_NOT_ALLOWED);
        }

        Set<GrantedAuthority> authorities = new HashSet<>(githubUser.getAuthorities());
        authorities.add(new SimpleGrantedAuthority(OwnerIdentityPolicy.OWNER_AUTHORITY));
        log.info("identity.oauth outcome=accepted provider=github providerId={}", providerId);
        return new DefaultOAuth2User(authorities, githubUser.getAttributes(), "id");
    }

    private static OAuth2AuthenticationException authenticationFailure(String code) {
        return new OAuth2AuthenticationException(
                new OAuth2Error(code), "GitHub identity was not accepted");
    }

    private static String providerId(Object value) {
        if (value instanceof Number number) {
            return Long.toString(number.longValue());
        }
        if (value instanceof String stringValue && stringValue.matches("[0-9]+")) {
            return stringValue;
        }
        return null;
    }
}
