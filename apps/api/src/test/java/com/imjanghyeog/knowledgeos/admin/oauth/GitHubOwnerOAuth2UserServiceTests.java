package com.imjanghyeog.knowledgeos.admin.oauth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.time.Instant;
import java.util.Map;
import java.util.Set;

import com.imjanghyeog.knowledgeos.admin.application.OwnerIdentityPolicy;
import com.imjanghyeog.knowledgeos.admin.config.IdentityProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserService;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.OAuth2AccessToken;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.oauth2.core.user.OAuth2User;

@ExtendWith(OutputCaptureExtension.class)
class GitHubOwnerOAuth2UserServiceTests {

    private static final String SECRET_MARKER = "SYNTHETIC_OAUTH_TOKEN_SECRET_MARKER";

    @Test
    void stableNumericOwnerIdReceivesOwnerAuthorityWithoutLoggingToken(CapturedOutput output) {
        OAuth2UserService<OAuth2UserRequest, OAuth2User> delegate = mock();
        OAuth2UserRequest request = userRequest();
        when(delegate.loadUser(request)).thenReturn(githubUser(123456L, "mutable-owner-login"));
        GitHubOwnerOAuth2UserService service =
                new GitHubOwnerOAuth2UserService(delegate, ownerPolicy());

        OAuth2User result = service.loadUser(request);

        assertThat(result.getName()).isEqualTo("123456");
        assertThat(result.getAuthorities())
                .extracting("authority")
                .contains(OwnerIdentityPolicy.OWNER_AUTHORITY);
        assertThat(output).doesNotContain(SECRET_MARKER);
    }

    @Test
    void nonOwnerIsRejectedWithoutLoggingToken(CapturedOutput output) {
        OAuth2UserService<OAuth2UserRequest, OAuth2User> delegate = mock();
        OAuth2UserRequest request = userRequest();
        when(delegate.loadUser(request)).thenReturn(githubUser(999999L, "someone-else"));
        GitHubOwnerOAuth2UserService service =
                new GitHubOwnerOAuth2UserService(delegate, ownerPolicy());

        assertThatThrownBy(() -> service.loadUser(request))
                .isInstanceOf(OAuth2AuthenticationException.class)
                .satisfies(
                        error ->
                                assertThat(
                                                ((OAuth2AuthenticationException) error)
                                                        .getError()
                                                        .getErrorCode())
                                        .isEqualTo(GitHubOwnerOAuth2UserService.OWNER_NOT_ALLOWED));
        assertThat(output).doesNotContain(SECRET_MARKER);
    }

    private static OwnerIdentityPolicy ownerPolicy() {
        IdentityProperties properties =
                new IdentityProperties(
                        "123456",
                        URI.create("https://knowledge.example.test"),
                        com.imjanghyeog.knowledgeos.LocalOwnerTestCredentials.HASH);
        return new OwnerIdentityPolicy(properties);
    }

    private static OAuth2User githubUser(long id, String login) {
        return new DefaultOAuth2User(
                Set.of(new SimpleGrantedAuthority("SCOPE_read:user")),
                Map.of("id", id, "login", login),
                "id");
    }

    private static OAuth2UserRequest userRequest() {
        ClientRegistration registration =
                ClientRegistration.withRegistrationId("github")
                        .clientId("synthetic-client")
                        .clientSecret("synthetic-secret")
                        .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                        .redirectUri("https://knowledge.example.test/login/oauth2/code/github")
                        .authorizationUri("https://github.example.test/authorize")
                        .tokenUri("https://github.example.test/token")
                        .userInfoUri("https://github.example.test/user")
                        .userNameAttributeName("id")
                        .clientName("GitHub")
                        .build();
        OAuth2AccessToken accessToken =
                new OAuth2AccessToken(
                        OAuth2AccessToken.TokenType.BEARER,
                        SECRET_MARKER,
                        Instant.now(),
                        Instant.now().plusSeconds(300));
        return new OAuth2UserRequest(registration, accessToken);
    }
}
