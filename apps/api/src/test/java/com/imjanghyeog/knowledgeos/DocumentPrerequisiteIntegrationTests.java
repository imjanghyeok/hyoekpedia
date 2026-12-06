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
class DocumentPrerequisiteIntegrationTests {
    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcClient jdbcClient;
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void firstPublishAndLaterSavesExposeOnlyPublicPrerequisites() throws Exception {
        String first = published("Public prerequisite", "prereq-first", "PUBLIC");
        String hidden = published("Hidden prerequisite", "prereq-hidden", "UNLISTED");
        String retired = published("Withdrawn prerequisite", "prereq-withdrawn", "PUBLIC");
        unpublish(retired, 2);
        String dependent = create("Dependent");
        replace(dependent, 1, List.of(first, hidden, retired), 200);
        mockMvc.perform(get("/api/public/documents/prereq-first/backlinks"))
                .andExpect(jsonPath("$.requiredBy").isEmpty());
        publish(dependent, 2, "prereq-dependent", "PUBLIC");
        mockMvc.perform(get("/api/public/documents/prereq-first/backlinks"))
                .andExpect(jsonPath("$.requiredBy[0].slug").value("prereq-dependent"));
        String json =
                mockMvc.perform(get("/api/public/documents/prereq-dependent/prerequisites"))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(json)
                .contains("Public prerequisite")
                .doesNotContain("Hidden", "Withdrawn", hidden, retired);
        replace(dependent, 3, List.of(), 200);
        mockMvc.perform(get("/api/public/documents/prereq-dependent/prerequisites"))
                .andExpect(jsonPath("$").isEmpty());
        mockMvc.perform(get("/api/public/documents/prereq-first/backlinks"))
                .andExpect(jsonPath("$.requiredBy").isEmpty());
    }

    @Test
    void aCyclicPrerequisiteRollsBackTheWholeArticleSave() throws Exception {
        String a = published("Cycle A", "cycle-a", "PUBLIC");
        String b = published("Cycle B", "cycle-b", "PUBLIC");
        replace(b, 2, List.of(a), 200);
        mockMvc.perform(
                        save(a, 2, Map.of("prerequisiteArticleIds", List.of(b)), "Rejected body")
                                .with(owner())
                                .with(csrf()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DOCUMENT_RELATION_CYCLE"));
        mockMvc.perform(get("/api/workspace/documents/{id}", a).with(owner()))
                .andExpect(jsonPath("$.currentRevisionNumber").value(2))
                .andExpect(jsonPath("$.contentMarkdown").value("Body"));
        replace(b, 3, List.of(), 200);
        replace(a, 2, List.of(b), 200);
        mockMvc.perform(get("/api/public/documents/cycle-a/prerequisites"))
                .andExpect(jsonPath("$[0].slug").value("cycle-b"));
    }

    @Test
    void concurrentOppositeEdgesCannotCreateWorkingCycle() throws Exception {
        String a = published("Concurrent A", "concurrent-a", "PUBLIC");
        String b = published("Concurrent B", "concurrent-b", "PUBLIC");
        var gate = new java.util.concurrent.CountDownLatch(1);
        try (var executor = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var first =
                    executor.submit(
                            () -> {
                                gate.await();
                                return changeStatus(a, 2, List.of(b));
                            });
            var second =
                    executor.submit(
                            () -> {
                                gate.await();
                                return changeStatus(b, 2, List.of(a));
                            });
            gate.countDown();
            assertThat(
                            List.of(
                                    first.get(20, java.util.concurrent.TimeUnit.SECONDS),
                                    second.get(20, java.util.concurrent.TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        }
        assertThat(
                        jdbcClient
                                .sql(
                                        "SELECT count(*) FROM document_prerequisites WHERE target_document_id IN (:a,:b)")
                                .param("a", java.util.UUID.fromString(a))
                                .param("b", java.util.UUID.fromString(b))
                                .query(Integer.class)
                                .single())
                .isEqualTo(1);
    }

    @Test
    void ownerCsrfSelfDuplicateStaleAndExistingRelatedBacklinks() throws Exception {
        String a = published("Related A", "backrelated-a", "PUBLIC");
        String b = published("Related B", "backrelated-b", "PUBLIC");
        mockMvc.perform(get("/api/workspace/documents/{id}/prerequisites", a))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/workspace/documents/{id}/prerequisites", a).with(nonOwner()))
                .andExpect(status().isForbidden());
        mockMvc.perform(
                        save(a, 2, Map.of("prerequisiteArticleIds", List.of(b)), "Body")
                                .with(owner()))
                .andExpect(status().isForbidden());
        mockMvc.perform(
                        put("/api/workspace/documents/{id}/prerequisites", a)
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content("{}"))
                .andExpect(status().isMethodNotAllowed());
        replace(a, 2, List.of(a), 400);
        replace(a, 2, List.of(b, b), 400);
        replace(a, 1, List.of(b), 409);
        mockMvc.perform(
                        save(a, 2, Map.of("relatedArticleIds", List.of(b)), "Body")
                                .with(owner())
                                .with(csrf()))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/public/documents/backrelated-b/backlinks"))
                .andExpect(jsonPath("$.relatedBy[0].slug").value("backrelated-a"))
                .andExpect(jsonPath("$.relatedBy[0].id").doesNotExist());
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(jsonPath("$.paths['/api/public/documents/{slug}/backlinks']").exists())
                .andExpect(
                        jsonPath("$.paths['/api/workspace/documents/{id}/prerequisites'].get")
                                .exists());
    }

    private int changeStatus(String id, int revision, List<String> targets) throws Exception {
        return mockMvc.perform(
                        save(id, revision, Map.of("prerequisiteArticleIds", targets), "Body")
                                .with(owner())
                                .with(csrf()))
                .andReturn()
                .getResponse()
                .getStatus();
    }

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder save(
            String id, int revision, Map<String, Object> links, String body) throws Exception {
        var current =
                mapper.readTree(
                        mockMvc.perform(get("/api/workspace/documents/{id}", id).with(owner()))
                                .andExpect(status().isOk())
                                .andReturn()
                                .getResponse()
                                .getContentAsString());
        return put("/api/workspace/documents/{id}", id)
                .contentType("application/json")
                .content(
                        mapper.writeValueAsString(
                                Map.of(
                                        "expectedRevisionNumber", revision,
                                        "title", current.path("title").asText(),
                                        "contentMarkdown", body,
                                        "lifecycle", current.path("lifecycle").asText(),
                                        "links", links)));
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

    private void replace(String id, int revision, List<String> targets, int expectedStatus)
            throws Exception {
        mockMvc.perform(
                        save(id, revision, Map.of("prerequisiteArticleIds", targets), "Body")
                                .with(owner())
                                .with(csrf()))
                .andExpect(status().is(expectedStatus));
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
