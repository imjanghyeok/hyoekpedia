package com.imjanghyeog.knowledgeos;

import static com.imjanghyeog.knowledgeos.admin.application.OwnerIdentityPolicy.OWNER_AUTHORITY;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oauth2Login;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.Set;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.imjanghyeog.knowledgeos.article.application.SafeMarkdownRenderer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.OAuth2LoginRequestPostProcessor;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
@ExtendWith(OutputCaptureExtension.class)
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
class MarkdownPreviewIntegrationTests {
    private static final String PATH = "/api/workspace/markdown-preview";

    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcClient jdbcClient;
    @Autowired private SafeMarkdownRenderer renderer;
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void sameRendererWithoutSavingRevisionsOrLoggingBody(CapturedOutput output) throws Exception {
        mockMvc.perform(
                        post("/api/workspace/documents")
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        mapper.writeValueAsString(
                                                Map.of(
                                                        "type",
                                                        "KNOWLEDGE",
                                                        "title",
                                                        "Existing private document",
                                                        "contentMarkdown",
                                                        "Stored body",
                                                        "knowledgeMaturity",
                                                        "SEED"))))
                .andExpect(status().isCreated());
        var documents = jdbcClient.sql("SELECT * FROM documents ORDER BY id").query().listOfRows();
        var revisions =
                jdbcClient.sql("SELECT * FROM document_revisions ORDER BY id").query().listOfRows();
        var audits = jdbcClient.sql("SELECT * FROM audit_events ORDER BY id").query().listOfRows();
        String marker = "unsaved-private-preview-marker";
        String markdown =
                "## "
                        + marker
                        + "\n\n| A | B |\n| --- | --- |\n| one | two |\n\n"
                        + "```js\n<script>alert('code')</script>\n```\n\n<script>alert('raw')</script>\n\n"
                        + "[unsafe](javascript:alert(1))\n\n![remote](https://example.test/image.png)";
        var expected = renderer.render(markdown);
        mockMvc.perform(
                        post(PATH)
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        mapper.writeValueAsString(
                                                Map.of("contentMarkdown", markdown))))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.renderedHtml").value(expected.html()))
                .andExpect(jsonPath("$.renderingPolicyVersion").value(expected.policyVersion()))
                .andExpect(jsonPath("$.contentMarkdown").doesNotExist());
        assertThat(expected.html()).doesNotContain("<script", "javascript:", "<img");
        assertThat(jdbcClient.sql("SELECT * FROM documents ORDER BY id").query().listOfRows())
                .isEqualTo(documents);
        assertThat(
                        jdbcClient
                                .sql("SELECT * FROM document_revisions ORDER BY id")
                                .query()
                                .listOfRows())
                .isEqualTo(revisions);
        assertThat(jdbcClient.sql("SELECT * FROM audit_events ORDER BY id").query().listOfRows())
                .isEqualTo(audits);
        assertThat(output.getAll()).doesNotContain(marker);
    }

    @Test
    void requiresOwnerAndCsrf() throws Exception {
        String body = "{\"contentMarkdown\":\"Secret draft\"}";
        mockMvc.perform(post(PATH).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));
        mockMvc.perform(
                        post(PATH)
                                .with(nonOwner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(body))
                .andExpect(status().isForbidden())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.code").value("OWNER_ACCESS_REQUIRED"));
        mockMvc.perform(post(PATH).with(owner()).contentType("application/json").content(body))
                .andExpect(status().isForbidden())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.code").value("CSRF_TOKEN_INVALID"));
        mockMvc.perform(
                        post(PATH)
                                .with(owner())
                                .with(csrf().useInvalidToken())
                                .contentType("application/json")
                                .content(body))
                .andExpect(status().isForbidden())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.code").value("CSRF_TOKEN_INVALID"));
    }

    @Test
    void acceptsEmptyAndExactUtf16LimitRejectsExcessWithoutEcho(CapturedOutput output)
            throws Exception {
        for (String text : new String[] {"", "x".repeat(200000), "😀".repeat(100000)}) {
            mockMvc.perform(
                            post(PATH)
                                    .with(owner())
                                    .with(csrf())
                                    .contentType("application/json")
                                    .content(
                                            mapper.writeValueAsString(
                                                    Map.of("contentMarkdown", text))))
                    .andExpect(status().isOk())
                    .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"));
        }
        String marker = "never-log-rejected-private-preview";
        for (String text :
                new String[] {
                    "x".repeat(200001), marker + "x".repeat(200001), "😀".repeat(100000) + "x"
                }) {
            String result =
                    mockMvc.perform(
                                    post(PATH)
                                            .with(owner())
                                            .with(csrf())
                                            .contentType("application/json")
                                            .content(
                                                    mapper.writeValueAsString(
                                                            Map.of("contentMarkdown", text))))
                            .andExpect(status().isBadRequest())
                            .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                            .andExpect(jsonPath("$.code").value("PUBLICATION_VALIDATION_FAILED"))
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            assertThat(result).doesNotContain(marker, "contentMarkdown");
        }
        assertThat(output.getAll()).doesNotContain(marker);
    }

    @Test
    void rejectsMissingNullAndMalformedJsonWithoutParserInputLeak(CapturedOutput output)
            throws Exception {
        String marker = "malformed-private-preview-marker";
        for (String body :
                new String[] {
                    "",
                    "null",
                    "{}",
                    "{\"contentMarkdown\":null}",
                    "{\"contentMarkdown\":[]}",
                    "{\"contentMarkdown\":{}}",
                    "{\"contentMarkdown\":\"" + marker
                }) {
            String result =
                    mockMvc.perform(
                                    post(PATH)
                                            .with(owner())
                                            .with(csrf())
                                            .contentType("application/json")
                                            .content(body))
                            .andExpect(status().isBadRequest())
                            .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                            .andExpect(jsonPath("$.code").value("PUBLICATION_VALIDATION_FAILED"))
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            assertThat(result).doesNotContain(marker, "contentMarkdown");
        }
        assertThat(output.getAll()).doesNotContain(marker);
    }

    @Test
    void openApiDescribesOwnerPreviewAndBodyLimit() throws Exception {
        mockMvc.perform(get("/v3/api-docs").with(owner()))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/markdown-preview'].post.security[0].ownerSession")
                                .isArray())
                .andExpect(
                        jsonPath("$.paths['/api/workspace/markdown-preview'].post.responses['400']")
                                .exists())
                .andExpect(
                        jsonPath("$.paths['/api/workspace/markdown-preview'].post.responses['401']")
                                .exists())
                .andExpect(
                        jsonPath("$.paths['/api/workspace/markdown-preview'].post.responses['403']")
                                .exists())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.UnsavedMarkdownPreviewRequest.properties.contentMarkdown.maxLength")
                                .value(200000))
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.UnsavedMarkdownPreviewResponse.properties.renderedHtml")
                                .exists())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.UnsavedMarkdownPreviewResponse.properties.renderingPolicyVersion")
                                .exists());
    }

    private static OAuth2LoginRequestPostProcessor owner() {
        OAuth2User user =
                new DefaultOAuth2User(
                        Set.of(new SimpleGrantedAuthority(OWNER_AUTHORITY)),
                        Map.of("id", 123456L, "login", "synthetic-owner"),
                        "id");
        return oauth2Login().oauth2User(user);
    }

    private static OAuth2LoginRequestPostProcessor nonOwner() {
        OAuth2User user =
                new DefaultOAuth2User(
                        Set.of(new SimpleGrantedAuthority("SCOPE_read:user")),
                        Map.of("id", 999999L, "login", "synthetic-non-owner"),
                        "id");
        return oauth2Login().oauth2User(user);
    }
}
