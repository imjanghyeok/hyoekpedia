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
class DocumentTagIntegrationTests {
    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcClient jdbcClient;
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void ownerCatalogueIncludesPrivateWorkingTagsButRequiresOwnerAndExcludesOtherOwners()
            throws Exception {
        String id = create("Private catalogue fixture");
        replace(id, 1, List.of("Owner catalogue private"), 200);
        mockMvc.perform(get("/api/workspace/tags")).andExpect(status().isUnauthorized());
        String body =
                mockMvc.perform(get("/api/workspace/tags").with(owner()))
                        .andExpect(status().isOk())
                        .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(body).contains("Owner catalogue private");
        jdbcClient
                .sql("UPDATE documents SET owner_provider_id='654321' WHERE id=CAST(:id AS uuid)")
                .param("id", id)
                .update();
        String filtered =
                mockMvc.perform(get("/api/workspace/tags").with(owner()))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(filtered).doesNotContain("Owner catalogue private");
        mockMvc.perform(get("/api/public/tags"))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$[?(@.normalizedName == 'owner catalogue private')]").isEmpty());
    }

    @Test
    void tagsNormalizeAndPublicSavesUpdateTagsImmediately() throws Exception {
        String id = create("Tagged article");
        replace(id, 1, List.of("  ＪＡＶＡ  ", "java"), 200);
        mockMvc.perform(get("/api/workspace/documents/{id}/tags", id).with(owner()))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.document.currentRevisionNumber").value(2))
                .andExpect(jsonPath("$.tags.length()").value(1))
                .andExpect(jsonPath("$.tags[0].normalizedName").value("java"))
                .andExpect(jsonPath("$.tags[0].displayName").value("JAVA"));
        replace(id, 2, List.of("Java"), 200);
        mockMvc.perform(get("/api/public/tags")).andExpect(jsonPath("$.length()").value(0));
        publish(id, 2, "tagged-article", "PUBLIC");
        mockMvc.perform(get("/api/public/tags"))
                .andExpect(jsonPath("$[0].normalizedName").value("java"));
        replace(id, 3, List.of("New tag"), 200);
        mockMvc.perform(get("/api/public/documents/tagged-article/tags"))
                .andExpect(jsonPath("$[0].normalizedName").value("new tag"));
        mockMvc.perform(get("/api/public/documents").param("tag", "java").param("q", "Tagged"))
                .andExpect(jsonPath("$.totalElements").value(0));
        mockMvc.perform(get("/api/public/documents").param("tag", "new tag"))
                .andExpect(jsonPath("$.totalElements").value(1));
        mockMvc.perform(
                        post("/api/workspace/documents/{id}/publish", id)
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        mapper.writeValueAsString(
                                                Map.of(
                                                        "expectedRevisionNumber",
                                                        4,
                                                        "slug",
                                                        "tagged-article",
                                                        "visibility",
                                                        "PUBLIC"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PUBLICATION_STATE_INVALID"));
        mockMvc.perform(
                        post("/api/workspace/documents/{id}/unpublish", id)
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content("{\"expectedRevisionNumber\":4}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/public/documents/tagged-article/tags"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PUBLIC_DOCUMENT_NOT_FOUND"));
        mockMvc.perform(get("/api/public/documents/unknown/tags"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PUBLIC_DOCUMENT_NOT_FOUND"));
        assertThat(
                        jdbcClient
                                .sql(
                                        "SELECT count(*) FROM audit_events WHERE event_type='DOCUMENT_TAGS_CHANGED' AND target_id=:id")
                                .param("id", java.util.UUID.fromString(id))
                                .query(Integer.class)
                                .single())
                .isZero();
    }

    @Test
    void invalidNamesOwnerCsrfAndStaleRevisionCannotChangeWorkingTags(CapturedOutput output)
            throws Exception {
        String id = create("Validation");
        String path = "/api/workspace/documents/" + id;
        String payload = tagPayload(id, 1, List.of("private-tag-marker"), "", null);
        mockMvc.perform(put(path).with(csrf()).contentType("application/json").content(payload))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(
                        put(path)
                                .with(nonOwner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(payload))
                .andExpect(status().isForbidden());
        mockMvc.perform(put(path).with(owner()).contentType("application/json").content(payload))
                .andExpect(status().isForbidden());
        for (List<String> names :
                List.of(
                        List.of(""),
                        List.of("x".repeat(49)),
                        List.of("tab\ttag"),
                        java.util.Collections.nCopies(11, "duplicate"))) {
            replace(id, 1, names, 400);
        }
        for (String body : List.of("null", "{}", "{bad")) {
            mockMvc.perform(
                            put(path)
                                    .with(owner())
                                    .with(csrf())
                                    .contentType("application/json")
                                    .content(body))
                    .andExpect(status().isBadRequest());
        }
        replace(id, 1, List.of("first"), 200);
        replace(id, 1, List.of("stale"), 409);
        replace(id, 2, List.of(), 200);
        mockMvc.perform(get(path + "/tags").with(owner()))
                .andExpect(jsonPath("$.tags.length()").value(0));
        assertThat(output.getAll()).doesNotContain("private-tag-marker");
    }

    @Test
    void concurrentGlobalNormalizationHasOneIdentityWithoutLosingEitherDocumentTag()
            throws Exception {
        String first = create("Concurrent first");
        String second = create("Concurrent second");
        var start = new java.util.concurrent.CountDownLatch(1);
        try (var executor = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var one =
                    executor.submit(
                            () -> {
                                start.await();
                                replace(first, 1, List.of("Shared"), 200);
                                return true;
                            });
            var two =
                    executor.submit(
                            () -> {
                                start.await();
                                replace(second, 1, List.of("SHARED"), 200);
                                return true;
                            });
            start.countDown();
            assertThat(one.get(15, java.util.concurrent.TimeUnit.SECONDS)).isTrue();
            assertThat(two.get(15, java.util.concurrent.TimeUnit.SECONDS)).isTrue();
        }
        assertThat(
                        jdbcClient
                                .sql("SELECT count(*) FROM tags WHERE normalized_name='shared'")
                                .query(Integer.class)
                                .single())
                .isEqualTo(1);
        assertThat(
                        jdbcClient
                                .sql(
                                        "SELECT count(*) FROM document_tags WHERE normalized_name='shared'")
                                .query(Integer.class)
                                .single())
                .isEqualTo(2);
    }

    @Test
    void concurrentReplacementOfOneDocumentRejectsTheStaleWriter() throws Exception {
        String id = create("Concurrent same document");
        var start = new java.util.concurrent.CountDownLatch(1);
        try (var executor = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var results = new java.util.ArrayList<java.util.concurrent.Future<Integer>>();
            for (String name : List.of("one", "two")) {
                results.add(
                        executor.submit(
                                () -> {
                                    start.await();
                                    return mockMvc.perform(
                                                    put("/api/workspace/documents/{id}", id)
                                                            .with(owner())
                                                            .with(csrf())
                                                            .contentType("application/json")
                                                            .content(
                                                                    tagPayload(
                                                                            id,
                                                                            1,
                                                                            List.of(name),
                                                                            "",
                                                                            null)))
                                            .andReturn()
                                            .getResponse()
                                            .getStatus();
                                }));
            }
            start.countDown();
            assertThat(
                            List.of(
                                    results.get(0).get(15, java.util.concurrent.TimeUnit.SECONDS),
                                    results.get(1).get(15, java.util.concurrent.TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        }
        mockMvc.perform(get("/api/workspace/documents/{id}/tags", id).with(owner()))
                .andExpect(jsonPath("$.document.currentRevisionNumber").value(2))
                .andExpect(jsonPath("$.tags.length()").value(1));
    }

    @Test
    void publishedDocumentWithoutTagsReturnsAnEmptyListInsteadOfNotFound() throws Exception {
        String id = create("Tagless article");
        publish(id, 1, "tagless-article", "PUBLIC");
        mockMvc.perform(get("/api/public/documents/tagless-article/tags"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void changeReasonHonorsTheArticleLimitAndRejectsTheWholeSave() throws Exception {
        String id = create("Reason boundary");
        publish(id, 1, "reason-boundary", "PUBLIC");
        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        tagPayload(
                                                id,
                                                2,
                                                List.of("boundary"),
                                                "x".repeat(500),
                                                "New body")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentRevisionNumber").value(3));
        assertThat(
                        jdbcClient
                                .sql(
                                        """
                        SELECT char_length(change_reason) FROM document_revisions
                        WHERE document_id=:id AND revision_number=3
                        """)
                                .param("id", java.util.UUID.fromString(id))
                                .query(Integer.class)
                                .single())
                .isEqualTo(500);
        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        tagPayload(
                                                id,
                                                3,
                                                List.of("rejected"),
                                                "x".repeat(501),
                                                "Rejected body")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("DOCUMENT_VALIDATION_FAILED"));
        mockMvc.perform(get("/api/workspace/documents/{id}/tags", id).with(owner()))
                .andExpect(jsonPath("$.document.currentRevisionNumber").value(3))
                .andExpect(jsonPath("$.tags[0].normalizedName").value("boundary"));
    }

    @Test
    void openApiExposesTagsThroughTheOwnerArticleSave() throws Exception {
        mockMvc.perform(get("/v3/api-docs").with(owner()))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/documents/{documentId}'].put.security[0].ownerSession")
                                .exists())
                .andExpect(
                        jsonPath("$.paths['/api/workspace/documents/{id}/tags'].put")
                                .doesNotExist())
                .andExpect(jsonPath("$.paths['/api/public/tags'].get").exists())
                .andExpect(jsonPath("$.components.schemas.ArticleLinks.properties.tags").exists());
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

    private void replace(String id, int revision, List<String> names, int expectedStatus)
            throws Exception {
        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(tagPayload(id, revision, names, "", null)))
                .andExpect(status().is(expectedStatus));
    }

    private String tagPayload(
            String id, int revision, List<String> names, String reason, String body)
            throws Exception {
        var row =
                jdbcClient
                        .sql(
                                "SELECT title,content_markdown,lifecycle_status FROM documents WHERE id=:id")
                        .param("id", java.util.UUID.fromString(id))
                        .query()
                        .singleRow();
        return mapper.writeValueAsString(
                Map.of(
                        "expectedRevisionNumber",
                        revision,
                        "title",
                        row.get("title"),
                        "contentMarkdown",
                        body == null ? row.get("content_markdown") : body,
                        "lifecycle",
                        row.get("lifecycle_status"),
                        "changeReason",
                        reason,
                        "links",
                        Map.of("tags", names)));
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
