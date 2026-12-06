package com.imjanghyeog.knowledgeos.admin.oauth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClient;

class DiscardingOAuth2AuthorizedClientRepositoryTests {

    private final DiscardingOAuth2AuthorizedClientRepository repository =
            new DiscardingOAuth2AuthorizedClientRepository();

    @Test
    void authorizedClientIsNeverRetained() {
        OAuth2AuthorizedClient authorizedClient = mock(OAuth2AuthorizedClient.class);
        Authentication principal = mock(Authentication.class);
        HttpServletRequest request = mock(HttpServletRequest.class);
        HttpServletResponse response = mock(HttpServletResponse.class);

        repository.saveAuthorizedClient(authorizedClient, principal, request, response);

        assertThat(
                        repository.<OAuth2AuthorizedClient>loadAuthorizedClient(
                                "github", principal, request))
                .isNull();
        repository.removeAuthorizedClient("github", principal, request, response);
    }
}
