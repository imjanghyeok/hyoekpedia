package com.imjanghyeog.knowledgeos;

import static com.imjanghyeog.knowledgeos.admin.application.OwnerIdentityPolicy.OWNER_AUTHORITY;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oauth2Login;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.Set;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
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
class ReadingPathIntegrationTests {
    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcClient jdbcClient;
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void aSeriesShowsOnlyPublicArticlesInSavedOrderWithoutPublishingSeparately() throws Exception {
        String first = published("Path first", "path-first", "PUBLIC");
        String second = published("Path second", "path-second", "PUBLIC");
        String draft = create("Private step");
        String id = path("Original path", List.of(first, draft, second));
        mockMvc.perform(get("/api/workspace/documents/{id}/series", first).with(owner()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(id));
        String slug = "series-" + id;
        mockMvc.perform(get("/api/public/reading-paths/" + slug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.steps.length()").value(2))
                .andExpect(jsonPath("$.steps[0].slug").value("path-first"))
                .andExpect(jsonPath("$.steps[1].slug").value("path-second"))
                .andExpect(jsonPath("$.steps[1].position").value(2))
                .andExpect(jsonPath("$.id").doesNotExist());

        edit(id, 1, "Updated path", List.of(second, draft, first), 200);
        mockMvc.perform(get("/api/public/reading-paths/" + slug))
                .andExpect(jsonPath("$.title").value("Updated path"))
                .andExpect(jsonPath("$.steps[0].slug").value("path-second"));
        mockMvc.perform(get("/api/public/documents/path-first/reading-paths"))
                .andExpect(jsonPath("$[0].slug").value(slug));

        unpublish(second, 2);
        mockMvc.perform(get("/api/public/reading-paths/" + slug))
                .andExpect(jsonPath("$.steps.length()").value(1))
                .andExpect(jsonPath("$.steps[0].slug").value("path-first"))
                .andExpect(jsonPath("$.steps[0].position").value(1));

        unpublish(first, 2);
        mockMvc.perform(get("/api/public/reading-paths/" + slug)).andExpect(status().isNotFound());
    }

    @Test
    void validationAuthorizationAndStaleEditsDoNotMutate() throws Exception {
        String draft = create("Draft step");
        String id = path("Needs publication", List.of(draft));
        assertThat(
                        jdbcClient
                                .sql(
                                        "SELECT count(*) FROM audit_events WHERE target_id=:id AND event_type='READING_PATH_CREATED'")
                                .param("id", java.util.UUID.fromString(id))
                                .query(Long.class)
                                .single())
                .isZero();
        mockMvc.perform(get("/api/public/reading-paths/needs-publication"))
                .andExpect(status().isNotFound());
        edit(id, 1, "Duplicate", List.of(draft, draft), 400);
        edit(id, 99, "Stale", List.of(draft), 409);
        edit(id, 1, "Missing", List.of(java.util.UUID.randomUUID().toString()), 400);
        mockMvc.perform(get("/api/workspace/reading-paths/" + id))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/workspace/reading-paths/" + id).with(nonOwner()))
                .andExpect(status().isForbidden());
        mockMvc.perform(
                        post("/api/workspace/reading-paths/" + id + "/archive")
                                .with(owner())
                                .contentType("application/json")
                                .content("{\"expectedRevisionNumber\":1}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/workspace/reading-paths/" + id).with(owner()))
                .andExpect(jsonPath("$.currentRevisionNumber").value(1))
                .andExpect(jsonPath("$.steps[0].publicEligible").value(false));
        mockMvc.perform(
                        post("/api/workspace/reading-paths/" + id + "/archive")
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content("{\"expectedRevisionNumber\":1}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.archived").value(true))
                .andExpect(jsonPath("$.currentRevisionNumber").value(2));
        mockMvc.perform(get("/api/public/reading-paths?page=-1"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/public/documents/secret-missing/reading-paths"))
                .andExpect(status().isNotFound());
        path("Empty", List.of());
        mockMvc.perform(get("/api/public/reading-paths/empty")).andExpect(status().isNotFound());
    }

    @Test
    void contractExposesDistinctOwnerAndPublicSchemasAndStaticCommands() throws Exception {
        String json =
                mockMvc.perform(get("/v3/api-docs").with(owner()))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(json)
                .contains(
                        "/api/workspace/reading-paths/{id}/archive",
                        "ReadingPathWorkspacePath",
                        "ReadingPathPublicPath");
        assertThat(json)
                .doesNotContain(
                        "/api/workspace/reading-paths/{id}/publish",
                        "/api/workspace/reading-paths/{id}/unpublish");
        var schema =
                mapper.readTree(json)
                        .path("components")
                        .path("schemas")
                        .path("ReadingPathPublicPath")
                        .path("properties");
        assertThat(schema.has("id")).isFalse();
        assertThat(schema.has("ownerId")).isFalse();
        assertThat(schema.has("steps")).isTrue();
    }

    private String path(String title, List<String> documents) throws Exception {
        String body =
                mockMvc.perform(
                                post("/api/workspace/reading-paths")
                                        .header("X-Correlation-ID", "path-review-correlation")
                                        .with(owner())
                                        .with(csrf())
                                        .contentType("application/json")
                                        .content(
                                                mapper.writeValueAsString(
                                                        Map.of(
                                                                "title",
                                                                title,
                                                                "introduction",
                                                                "Read in this order",
                                                                "audience",
                                                                "Developers",
                                                                "documentIds",
                                                                documents))))
                        .andExpect(status().isCreated())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return mapper.readTree(body).get("id").asText();
    }

    private void edit(String id, int revision, String title, List<String> documents, int statusCode)
            throws Exception {
        mockMvc.perform(
                        put("/api/workspace/reading-paths/" + id)
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        mapper.writeValueAsString(
                                                Map.of(
                                                        "title",
                                                        title,
                                                        "introduction",
                                                        "Updated",
                                                        "audience",
                                                        "Developers",
                                                        "documentIds",
                                                        documents,
                                                        "expectedRevisionNumber",
                                                        revision))))
                .andExpect(status().is(statusCode));
    }

    private String published(String title, String slug, String visibility) throws Exception {
        String id = create(title);
        publish(id, 1, slug, visibility);
        return id;
    }

    private void unpublish(String id, int revision) throws Exception {
        mockMvc.perform(
                        post("/api/workspace/documents/{id}/unpublish", id)
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        mapper.writeValueAsString(
                                                Map.of("expectedRevisionNumber", revision))))
                .andExpect(status().isOk());
    }

    private String create(String title) throws Exception {
        String body =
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
                                                                title,
                                                                "contentMarkdown",
                                                                "Body",
                                                                "knowledgeMaturity",
                                                                "SEED"))))
                        .andExpect(status().isCreated())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return mapper.readTree(body).get("id").asText();
    }

    private void publish(String id, int revision, String slug, String visibility) throws Exception {
        mockMvc.perform(
                        post("/api/workspace/documents/{id}/publish", id)
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        mapper.writeValueAsString(
                                                Map.of(
                                                        "expectedRevisionNumber",
                                                        revision,
                                                        "slug",
                                                        slug,
                                                        "visibility",
                                                        "PUBLIC"))))
                .andExpect(status().isOk());
        if ("UNLISTED".equals(visibility)) {
            LegacyPublicationFixtures.markDocumentUnlisted(jdbcClient, id);
        }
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
