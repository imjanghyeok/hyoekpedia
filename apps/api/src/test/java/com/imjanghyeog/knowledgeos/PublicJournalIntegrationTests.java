package com.imjanghyeog.knowledgeos;

import static com.imjanghyeog.knowledgeos.admin.application.OwnerIdentityPolicy.OWNER_AUTHORITY;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oauth2Login;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.Set;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.OAuth2LoginRequestPostProcessor;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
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
class PublicJournalIntegrationTests {
    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mvc;
    @Autowired private JdbcClient jdbc;
    private final ObjectMapper mapper = new ObjectMapper();

    private OAuth2LoginRequestPostProcessor owner() {
        return oauth2Login()
                .oauth2User(
                        new DefaultOAuth2User(
                                Set.of(new SimpleGrantedAuthority(OWNER_AUTHORITY)),
                                Map.of("id", "123456"),
                                "id"));
    }

    @Test
    void journalUsesThePublicArticleFilterAndCurrentUpdateOrder() throws Exception {
        String older = create("First journal", "JOURNAL");
        publish(older, "first-journal");
        publish(create("Newer journal", "JOURNAL"), "newer-journal");
        publish(create("Dictionary entry", "DICTIONARY"), "dictionary-entry");
        create("Draft journal", "JOURNAL");
        jdbc.sql(
                        "UPDATE documents SET published_at='2020-01-01T00:00:00Z',updated_at='2020-01-01T00:00:00Z' WHERE id=CAST(:id AS uuid)")
                .param("id", older)
                .update();

        send(
                put("/api/workspace/documents/{id}", older),
                Map.of(
                        "expectedRevisionNumber",
                        2,
                        "title",
                        "Updated first journal",
                        "contentMarkdown",
                        "Updated body",
                        "articleSection",
                        "JOURNAL",
                        "lifecycle",
                        "PUBLISHED"),
                200);
        mvc.perform(get("/api/public/documents?section=JOURNAL&order=UPDATED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.items[0].title").value("Updated first journal"))
                .andExpect(jsonPath("$.items[0].publishedAt").value("2020-01-01T00:00:00Z"))
                .andExpect(jsonPath("$.items[0].id").doesNotExist())
                .andExpect(jsonPath("$.items[0].contentMarkdown").doesNotExist());
        mvc.perform(get("/api/public/documents?section=JOURNAL&order=PUBLISHED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].slug").value("newer-journal"));
    }

    @Test
    void retiredSourcePathsAreAbsentFromRoutingAndContract() throws Exception {
        mvc.perform(get("/api/workspace/sources").with(owner())).andExpect(status().isNotFound());
        for (String path :
                List.of(
                        "/api/public/journal",
                        "/api/public/journal/collections",
                        "/api/public/hub")) {
            mvc.perform(get(path)).andExpect(status().isNotFound());
        }
        var contract =
                mvc.perform(get("/v3/api-docs"))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        var paths = mapper.readTree(contract).get("paths");
        assertThat(paths.get("/api/public/documents").get("get").get("parameters").toString())
                .contains("order", "PUBLISHED", "UPDATED", "section", "JOURNAL");
        assertThat(paths.has("/api/workspace/sources")).isFalse();
        assertThat(paths.has("/api/public/documents/{slug}/sources")).isFalse();
    }

    private String create(String title, String section) throws Exception {
        return mapper.readTree(
                        send(
                                post("/api/workspace/documents"),
                                Map.of(
                                        "title",
                                        title,
                                        "contentMarkdown",
                                        "Fixture body",
                                        "articleSection",
                                        section),
                                201))
                .get("id")
                .asText();
    }

    private void publish(String id, String slug) throws Exception {
        send(
                post("/api/workspace/documents/{id}/publish", id),
                Map.of("expectedRevisionNumber", 1, "slug", slug, "visibility", "PUBLIC"),
                200);
    }

    private String send(
            org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request,
            Object body,
            int expected)
            throws Exception {
        return mvc.perform(
                        request.with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(mapper.writeValueAsString(body)))
                .andExpect(status().is(expected))
                .andReturn()
                .getResponse()
                .getContentAsString();
    }
}
