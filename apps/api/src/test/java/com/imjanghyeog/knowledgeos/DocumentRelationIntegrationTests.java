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
class DocumentRelationIntegrationTests {
    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcClient jdbcClient;
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void orderedRelationsUpdateWithTheArticleAndHideWithdrawnTargets() throws Exception {
        String first = published("First public target", "related-first", "PUBLIC");
        String second = published("Second public target", "related-second", "PUBLIC");
        String source = create("Related source");
        replace(source, 1, List.of(second, first), 200);
        replace(source, 2, List.of(second, first), 200);
        publish(source, 2, "related-source", "PUBLIC");
        assertRelated("related-source", List.of("related-second", "related-first"));
        mockMvc.perform(
                        put("/api/workspace/documents/{id}", first)
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        """
                                {"expectedRevisionNumber":2,"title":"Updated target","contentMarkdown":"Body","lifecycle":"PUBLISHED"}
                                """))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/public/documents/related-source/related"))
                .andExpect(jsonPath("$[1].title").value("Updated target"));
        unpublish(second, 2);
        assertRelated("related-source", List.of("related-first"));
        publish(second, 3, "related-second", "PUBLIC");
        assertRelated("related-source", List.of("related-second", "related-first"));
        replace(source, 3, List.of(first), 200);
        assertRelated("related-source", List.of("related-first"));
        unpublish(source, 4);
        mockMvc.perform(get("/api/public/documents/related-source/related"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PUBLIC_DOCUMENT_NOT_FOUND"));
    }

    @Test
    void targetPrivacyMatrixExcludesHiddenMetadataButKeepsOwnerRelations() throws Exception {
        String unlisted = published("Hidden unlisted title", "target-unlisted", "UNLISTED");
        String draft = published("Hidden private title", "target-private", "PUBLIC");
        unpublish(draft, 2);
        String archived = published("Hidden archive title", "target-archive", "PUBLIC");
        unpublish(archived, 2);
        jdbcClient
                .sql(
                        "UPDATE documents SET lifecycle_status='ARCHIVED',archived_at=now() WHERE id=CAST(:id AS uuid)")
                .param("id", archived)
                .update();
        String source = create("Matrix source");
        replace(source, 1, List.of(unlisted, draft, archived), 200);
        publish(source, 2, "relation-matrix", "PUBLIC");
        assertRelated("relation-matrix", List.of());
        mockMvc.perform(get("/api/workspace/documents/{id}/related", source).with(owner()))
                .andExpect(jsonPath("$.relatedDocuments.length()").value(3));
        mockMvc.perform(get("/api/public/documents/missing-relation-source/related"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PUBLIC_DOCUMENT_NOT_FOUND"));
    }

    @Test
    void ownerCandidatesAreExplicitAndInvalidOrUnauthorizedChangesAreRejected(CapturedOutput output)
            throws Exception {
        String target = published("Candidate unique title", "candidate-target", "PUBLIC");
        String source = create("Candidate source");
        String neverPublished = create("Candidate private no slug");
        String foreign = published("Foreign owned candidate", "foreign-owned-candidate", "PUBLIC");
        jdbcClient
                .sql("UPDATE documents SET owner_provider_id='999999' WHERE id=:id")
                .param("id", java.util.UUID.fromString(foreign))
                .update();
        replace(source, 1, List.of(foreign), 400);
        mockMvc.perform(
                        get("/api/workspace/documents/{id}/related-candidates", source)
                                .with(owner())
                                .param("q", "Foreign owned"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        mockMvc.perform(
                        get("/api/workspace/documents/{id}/related-candidates", source)
                                .with(owner())
                                .param("q", "Candidate unique"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(target));
        String path = "/api/workspace/documents/" + source;
        String payload = relationPayload(source, 1, List.of(target), "");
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
        replace(source, 1, List.of(source), 400);
        replace(source, 1, List.of(target, target), 400);
        replace(source, 1, List.of(java.util.UUID.randomUUID().toString()), 400);
        replace(source, 1, List.of(neverPublished), 400);
        replace(source, 1, java.util.Collections.nCopies(7, target), 400);
        for (String body :
                List.of(
                        "null",
                        "{}",
                        "{\"expectedRevisionNumber\":1,\"lifecycle\":\"DRAFT\",\"links\":{\"relatedArticleIds\":[null]}}",
                        "{\"expectedRevisionNumber\":1,\"links\":{\"relatedArticleIds\":[\"bad-uuid\"]}}")) {
            mockMvc.perform(
                            put(path)
                                    .with(owner())
                                    .with(csrf())
                                    .contentType("application/json")
                                    .content(body))
                    .andExpect(status().isBadRequest());
        }
        replace(source, 1, List.of(target), 200);
        replace(source, 1, List.of(), 409);
        replace(source, 2, List.of(), 200);
        assertThat(output.getAll()).doesNotContain("Candidate private no slug");
    }

    @Test
    void concurrentRelatedEditsHaveOneWinner() throws Exception {
        String target = published("Concurrent target", "concurrent-relation-target", "PUBLIC");
        String other = published("Other concurrent target", "concurrent-relation-other", "PUBLIC");
        String source = create("Concurrent source");
        var start = new java.util.concurrent.CountDownLatch(1);
        try (var executor = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var results = new java.util.ArrayList<java.util.concurrent.Future<Integer>>();
            for (String id : List.of(target, other)) {
                results.add(
                        executor.submit(
                                () -> {
                                    start.await();
                                    return mockMvc.perform(
                                                    put("/api/workspace/documents/{id}", source)
                                                            .with(owner())
                                                            .with(csrf())
                                                            .contentType("application/json")
                                                            .content(
                                                                    relationPayload(
                                                                            source,
                                                                            1,
                                                                            List.of(id),
                                                                            "")))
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
        mockMvc.perform(get("/api/workspace/documents/{id}/related", source).with(owner()))
                .andExpect(jsonPath("$.document.currentRevisionNumber").value(2))
                .andExpect(jsonPath("$.relatedDocuments.length()").value(1));
    }

    @Test
    void reasonBoundaryAndOpenApiMatchTheArticleSaveContract() throws Exception {
        String source = create("Related reason boundary");
        String target = published("Reason target", "reason-target", "PUBLIC");
        for (int length : List.of(501, 500)) {
            mockMvc.perform(
                            put("/api/workspace/documents/{id}", source)
                                    .with(owner())
                                    .with(csrf())
                                    .contentType("application/json")
                                    .content(
                                            relationPayload(
                                                    source,
                                                    1,
                                                    List.of(target),
                                                    "x".repeat(length))))
                    .andExpect(status().is(length == 500 ? 200 : 400));
        }
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/documents/{documentId}'].put.security[0].ownerSession")
                                .exists())
                .andExpect(
                        jsonPath("$.paths['/api/workspace/documents/{id}/related'].put")
                                .doesNotExist())
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/public/documents/{slug}/related'].get.responses['404']")
                                .exists())
                .andExpect(
                        jsonPath("$.components.schemas.ArticleLinks.properties.relatedArticleIds")
                                .exists());
    }

    private void assertRelated(String slug, List<String> expected) throws Exception {
        String json =
                mockMvc.perform(get("/api/public/documents/{slug}/related", slug))
                        .andExpect(status().isOk())
                        .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        var actual = new java.util.ArrayList<String>();
        for (var node : mapper.readTree(json)) {
            actual.add(node.get("slug").asText());
            assertThat(node.has("id")).isFalse();
            assertThat(node.has("totalElements")).isFalse();
        }
        assertThat(actual).isEqualTo(expected);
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
                        put("/api/workspace/documents/{id}", id)
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(relationPayload(id, revision, targets, "")))
                .andExpect(status().is(expectedStatus));
    }

    private String relationPayload(String id, int revision, List<String> targets, String reason)
            throws Exception {
        var row =
                jdbcClient
                        .sql(
                                "SELECT title,content_markdown,lifecycle_status FROM documents WHERE id=CAST(:id AS uuid)")
                        .param("id", id)
                        .query()
                        .singleRow();
        return mapper.writeValueAsString(
                Map.of(
                        "expectedRevisionNumber", revision,
                        "title", row.get("title"),
                        "contentMarkdown", row.get("content_markdown"),
                        "lifecycle", row.get("lifecycle_status"),
                        "changeReason", reason,
                        "links", Map.of("relatedArticleIds", targets)));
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
