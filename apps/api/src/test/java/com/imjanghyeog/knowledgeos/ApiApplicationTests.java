package com.imjanghyeog.knowledgeos;

import static com.imjanghyeog.knowledgeos.admin.application.OwnerIdentityPolicy.OWNER_AUTHORITY;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oauth2Login;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.Set;

import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizedClientRepository;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.OAuth2LoginRequestPostProcessor;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
@ActiveProfiles("production")
@AutoConfigureMockMvc
@SpringBootTest(
        properties = {
            "DB_URL=jdbc:postgresql://invalid/overridden-by-service-connection",
            "DB_USERNAME=test",
            "DB_PASSWORD=test",
            "knowledge-os.identity.owner-id=123456",
            "knowledge-os.identity.application-base-url=https://knowledge.example.test",
            "knowledge-os.identity.owner-password-hash=$2a$12$a8XEjZMky1WnEzUMGIInSeed0fiiG8nDQRyKSJIukYtJNHmlSZMFS"
        })
class ApiApplicationTests {

    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mockMvc;

    @Autowired private JdbcClient jdbcClient;

    @Autowired private Environment environment;

    @Autowired private ApplicationContext applicationContext;

    @Test
    void contextStartsAndFlywayMigratesAnEmptyPostgresDatabase() {
        Integer applied =
                jdbcClient
                        .sql(
                                """
                        SELECT COUNT(*)
                        FROM flyway_schema_history
                        WHERE version = '1' AND success = true
                        """)
                        .query(Integer.class)
                        .single();

        assertThat(applied).isEqualTo(1);
    }

    @Test
    void exposesLivenessReadinessAndOpenApi() throws Exception {
        mockMvc.perform(get("/livez"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
        mockMvc.perform(get("/readyz"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.openapi").value("3.1.0"))
                .andExpect(jsonPath("$.info.title").value("Knowledge OS API"))
                .andExpect(
                        jsonPath("$.components.schemas.VisualElementPayload.properties.type.enum")
                                .value(
                                        org.hamcrest.Matchers.hasItems(
                                                "BROWSER", "SERVER", "DATABASE", "COOKIE")))
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.VisualAnimationPayload.properties.color.enum")
                                .value(
                                        org.hamcrest.Matchers.hasItems(
                                                "CYAN", "GOLD", "PURPLE", "GREEN")))
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.VisualPublicationSceneView.properties.motion")
                                .exists())
                .andExpect(jsonPath("$.paths['/api/workspace/owner'].get").exists())
                .andExpect(jsonPath("$.paths['/api/public/authentication'].get").exists())
                .andExpect(jsonPath("$.paths['/api/owner/login'].get").exists())
                .andExpect(jsonPath("$.paths['/api/owner/session'].post.responses['429']").exists())
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/owner/session'].post.requestBody.content['application/x-www-form-urlencoded']")
                                .exists());
    }

    @Test
    void publicApiRemainsAnonymous() throws Exception {
        mockMvc.perform(get("/api/public/authentication"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provider").value("local"))
                .andExpect(jsonPath("$.loginPath").value("/login"));
    }

    @Test
    void anonymousWorkspaceRequestIsUnauthorizedWithStableError() throws Exception {
        mockMvc.perform(get("/api/workspace/owner").header("X-Correlation-ID", "anonymous-test"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(header().string("X-Correlation-ID", "anonymous-test"))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(cookie().doesNotExist("KNOWLEDGE_OS_SESSION"))
                .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"))
                .andExpect(jsonPath("$.correlationId").value("anonymous-test"));
    }

    @Test
    void authenticatedNonOwnerIsForbidden() throws Exception {
        mockMvc.perform(get("/api/workspace/owner").with(nonOwnerLogin()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("OWNER_ACCESS_REQUIRED"));
    }

    @Test
    void configuredOwnerCanReadCurrentOwnerAndCsrfToken() throws Exception {
        mockMvc.perform(get("/api/workspace/owner").with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.provider").value("local"))
                .andExpect(jsonPath("$.providerId").value("123456"))
                .andExpect(jsonPath("$.login").value("owner"))
                .andExpect(jsonPath("$.csrfHeaderName").value("X-CSRF-TOKEN"))
                .andExpect(jsonPath("$.csrfToken").isNotEmpty());
    }

    @Test
    void logoutWithoutCsrfTokenIsRejected() throws Exception {
        mockMvc.perform(post("/api/workspace/session/logout").with(ownerLogin()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("CSRF_TOKEN_INVALID"));
    }

    @Test
    void expiredSessionMutationIsUnauthorizedBeforeCsrfClassification() throws Exception {
        mockMvc.perform(
                        post("/api/workspace/session/logout")
                                .cookie(new Cookie("KNOWLEDGE_OS_SESSION", "expired-session-id"))
                                .header("X-CSRF-TOKEN", "stale-token"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));
    }

    @Test
    void csrfProtectedLogoutInvalidatesOwnerSession() throws Exception {
        MvcResult ownerResult =
                mockMvc.perform(get("/api/workspace/owner").with(ownerLogin()))
                        .andExpect(status().isOk())
                        .andReturn();
        MockHttpSession session = (MockHttpSession) ownerResult.getRequest().getSession(false);
        String csrfToken =
                JsonTestValues.stringValue(
                        ownerResult.getResponse().getContentAsString(), "csrfToken");
        String sessionId = session.getId();

        mockMvc.perform(
                        post("/api/workspace/session/logout")
                                .session(session)
                                .header("X-CSRF-TOKEN", csrfToken))
                .andExpect(status().isNoContent())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(cookie().maxAge("KNOWLEDGE_OS_SESSION", 0));

        assertThat(session.isInvalid()).isTrue();
        mockMvc.perform(
                        get("/api/workspace/owner")
                                .cookie(new Cookie("KNOWLEDGE_OS_SESSION", sessionId)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void expiredSessionIsUnauthorized() throws Exception {
        mockMvc.perform(
                        get("/api/workspace/owner")
                                .cookie(new Cookie("KNOWLEDGE_OS_SESSION", "expired-session-id")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));
    }

    @Test
    void crossOriginCredentialsAreNotEnabled() throws Exception {
        mockMvc.perform(
                        options("/api/workspace/owner")
                                .header(HttpHeaders.ORIGIN, "https://attacker.example")
                                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN))
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS));
    }

    @Test
    void productionProfileHasSecureCookieAndNoHeaderAuthenticationBypass() throws Exception {
        assertThat(environment.getProperty("server.servlet.session.cookie.secure", Boolean.class))
                .isTrue();
        assertThat(
                        environment.getProperty(
                                "server.servlet.session.cookie.http-only", Boolean.class))
                .isTrue();
        assertThat(environment.getProperty("server.servlet.session.cookie.same-site"))
                .isEqualTo("lax");
        assertThat(applicationContext.getBeanDefinitionNames())
                .noneMatch(name -> name.toLowerCase().contains("testauthentication"));
        assertThat(applicationContext.getBeansOfType(OAuth2AuthorizedClientRepository.class))
                .isEmpty();

        mockMvc.perform(get("/api/workspace/owner").header("X-Test-Owner", "true"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/oauth2/authorization/github").secure(true))
                .andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist(HttpHeaders.LOCATION));
    }

    @Test
    void actualLocalPasswordLoginRotatesSessionKeepsLegacyOwnerIdAndRequiresNewCsrf()
            throws Exception {
        java.util.UUID legacyId = java.util.UUID.randomUUID();
        jdbcClient
                .sql(
                        """
                INSERT INTO documents(id, owner_provider_id, document_type, title, content_markdown,
                    lifecycle_status, visibility, knowledge_maturity, current_revision_number, created_at, updated_at)
                VALUES (:id, '123456', 'KNOWLEDGE', 'Legacy owner article', 'Private body',
                    'DRAFT', 'PRIVATE', 'SEED', 1, now(), now())
                """)
                .param("id", legacyId)
                .update();
        MvcResult loginPage =
                mockMvc.perform(get("/api/owner/login"))
                        .andExpect(status().isOk())
                        .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                        .andReturn();
        MockHttpSession previous = (MockHttpSession) loginPage.getRequest().getSession(false);
        String oldId = previous.getId();
        String token =
                JsonTestValues.stringValue(
                        loginPage.getResponse().getContentAsString(), "csrfToken");
        MvcResult loggedIn =
                mockMvc.perform(
                                post("/api/owner/session")
                                        .session(previous)
                                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                                        .header("X-CSRF-TOKEN", token)
                                        .param("username", "owner")
                                        .param("password", LocalOwnerTestCredentials.PASSWORD))
                        .andExpect(status().isNoContent())
                        .andExpect(header().doesNotExist(HttpHeaders.LOCATION))
                        .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                        .andReturn();
        MockHttpSession authenticated = (MockHttpSession) loggedIn.getRequest().getSession(false);
        assertThat(authenticated.getId()).isNotEqualTo(oldId);
        MvcResult owner =
                mockMvc.perform(get("/api/workspace/owner").session(authenticated))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.provider").value("local"))
                        .andExpect(jsonPath("$.providerId").value("123456"))
                        .andExpect(jsonPath("$.login").value("owner"))
                        .andReturn();
        mockMvc.perform(get("/api/workspace/documents/{id}", legacyId).session(authenticated))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Legacy owner article"));
        mockMvc.perform(
                        post("/api/workspace/session/logout")
                                .session(authenticated)
                                .header("X-CSRF-TOKEN", token))
                .andExpect(status().isForbidden());
        String newToken =
                JsonTestValues.stringValue(owner.getResponse().getContentAsString(), "csrfToken");
        mockMvc.perform(
                        post("/api/workspace/session/logout")
                                .session(authenticated)
                                .header("X-CSRF-TOKEN", newToken))
                .andExpect(status().isNoContent());
        assertThat(authenticated.isInvalid()).isTrue();
    }

    @Test
    void localLoginRejectsMissingCsrfAndWrongCredentialsWithoutRedirectOrSession()
            throws Exception {
        mockMvc.perform(
                        post("/api/owner/session")
                                .param("username", "owner")
                                .param("password", LocalOwnerTestCredentials.PASSWORD))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"));
        for (String[] input :
                new String[][] {
                    {"owner", "incorrect-password-123456"},
                    {"other", LocalOwnerTestCredentials.PASSWORD},
                    {"owner", "가".repeat(30)}
                }) {
            MvcResult page = mockMvc.perform(get("/api/owner/login")).andReturn();
            MockHttpSession session = (MockHttpSession) page.getRequest().getSession(false);
            String token =
                    JsonTestValues.stringValue(
                            page.getResponse().getContentAsString(), "csrfToken");
            mockMvc.perform(
                            post("/api/owner/session")
                                    .session(session)
                                    .header("X-CSRF-TOKEN", token)
                                    .param("username", input[0])
                                    .param("password", input[1]))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("OWNER_LOGIN_FAILED"))
                    .andExpect(header().doesNotExist(HttpHeaders.LOCATION));
            mockMvc.perform(get("/api/workspace/owner").session(session))
                    .andExpect(status().isUnauthorized());
        }
    }

    @Test
    @org.springframework.test.annotation.DirtiesContext
    void actualSecurityChainLimitsFailedLocalLoginsAcrossAnonymousSessions() throws Exception {
        mockMvc.perform(
                        post("/api/owner/session")
                                .with(
                                        org.springframework.security.test.web.servlet.request
                                                .SecurityMockMvcRequestPostProcessors.csrf())
                                .param("username", "owner")
                                .param("password", LocalOwnerTestCredentials.PASSWORD))
                .andExpect(status().isNoContent());
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(
                            post("/api/owner/session")
                                    .with(
                                            org.springframework.security.test.web.servlet.request
                                                    .SecurityMockMvcRequestPostProcessors.csrf())
                                    .param("username", "not-owner-" + i)
                                    .param("password", "wrong-password-value"))
                    .andExpect(status().isUnauthorized());
        }
        mockMvc.perform(
                        post("/api/owner/session")
                                .with(
                                        org.springframework.security.test.web.servlet.request
                                                .SecurityMockMvcRequestPostProcessors.csrf())
                                .param("username", "owner")
                                .param("password", LocalOwnerTestCredentials.PASSWORD)
                                .header("X-Forwarded-For", "127.0.0.2"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("OWNER_LOGIN_RATE_LIMITED"))
                .andExpect(header().string("Retry-After", "300"));
    }

    private static OAuth2LoginRequestPostProcessor ownerLogin() {
        OAuth2User owner =
                new DefaultOAuth2User(
                        Set.of(new SimpleGrantedAuthority(OWNER_AUTHORITY)),
                        Map.of("id", 123456L, "login", "synthetic-owner"),
                        "id");
        return oauth2Login().oauth2User(owner);
    }

    private static OAuth2LoginRequestPostProcessor nonOwnerLogin() {
        OAuth2User nonOwner =
                new DefaultOAuth2User(
                        Set.of(new SimpleGrantedAuthority("SCOPE_read:user")),
                        Map.of("id", 999999L, "login", "synthetic-non-owner"),
                        "id");
        return oauth2Login().oauth2User(nonOwner);
    }
}
