package com.imjanghyeog.knowledgeos;

import static com.imjanghyeog.knowledgeos.admin.application.OwnerIdentityPolicy.OWNER_AUTHORITY;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oauth2Login;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.imjanghyeog.knowledgeos.article.application.ConnectionAnalysisService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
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
class AutomaticConnectionsIntegrationTests {
    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired MockMvc mvc;
    @Autowired JdbcClient jdbc;
    @Autowired ConnectionAnalysisService analysis;
    private final ObjectMapper mapper = new ObjectMapper();

    @BeforeEach
    void isolatedData() {
        jdbc.sql("TRUNCATE documents CASCADE").update();
    }

    @Test
    void connectionsUseCurrentSavedContentAndOnlyPublicTargets() throws Exception {
        JsonNode a = publish(create("Link target", "A"), "auto-a", "PUBLIC");
        JsonNode b = publish(tags(create("Tag target", "B"), "shared"), "auto-b", "PUBLIC");
        JsonNode hidden =
                publish(
                        tags(create("HIDDEN-TARGET", "SECRET"), "shared"),
                        "auto-hidden",
                        "UNLISTED");
        JsonNode source =
                tags(
                        create("Source", "[A](/knowledge/auto-a) [hidden](/knowledge/auto-hidden)"),
                        "shared");
        drain();
        assertThat(related(source, false).toString())
                .contains("Link target", "Tag target", "HIDDEN-TARGET");
        source = publish(source, "auto-source", "PUBLIC");
        drain();
        String publicResult = related(source, true).toString();
        assertThat(publicResult)
                .contains("auto-a", "auto-b")
                .doesNotContain("auto-hidden", "HIDDEN-TARGET", hidden.get("id").asText());
        source = edit(source, "Updated public title", "[only hidden](/knowledge/auto-hidden)");
        source = tags(source, "different");
        drain();
        assertThat(related(source, false).toString())
                .contains("HIDDEN-TARGET")
                .doesNotContain("Link target", "Tag target");
        assertThat(related(source, true)).isEmpty();
        analysis.backfill("123456");
        drain();
        assertThat(related(source, true)).isEmpty();
        String graph =
                mvc.perform(get("/api/public/knowledge-graph"))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(graph)
                .contains("auto-a", "auto-b", "Updated public title")
                .doesNotContain("HIDDEN-TARGET", "auto-hidden");
        assertThat(a.get("id")).isNotNull();
        assertThat(b.get("id")).isNotNull();
    }

    @Test
    void removingAndReorderingAutomaticConnectionsPersistsThroughRetriesAndPublication()
            throws Exception {
        JsonNode a = publish(create("A", "A"), "auto-a", "PUBLIC");
        JsonNode b = publish(create("B", "B"), "auto-b", "PUBLIC");
        JsonNode source =
                publish(
                        create("Source", "[A](/knowledge/auto-a) [B](/knowledge/auto-b)"),
                        "auto-source",
                        "PUBLIC");
        drain();
        source = manual(source, List.of(b.get("id").asText()));
        drain();
        assertThat(ids(related(source, false))).containsExactly(b.get("id").asText());
        assertThat(slugs(related(source, true))).containsExactly("auto-b");
        source = edit(source, "Edited", "[A](/knowledge/auto-a) [B](/knowledge/auto-b)");
        analysis.retry("123456", id(source));
        drain();
        assertThat(ids(related(source, false))).containsExactly(b.get("id").asText());
        assertThat(slugs(related(source, true))).containsExactly("auto-b");
        // Explicit re-add clears only that target suppression and preserves the selected order.
        source = manual(source, List.of(b.get("id").asText(), a.get("id").asText()));
        drain();
        assertThat(ids(related(source, false)))
                .containsExactly(b.get("id").asText(), a.get("id").asText());
        assertThat(slugs(related(source, true))).containsExactly("auto-b", "auto-a");
    }

    @Test
    void oldClaimCannotOverrideManualRemovalAndWithdrawalSupersedesPublishedWork()
            throws Exception {
        JsonNode a = publish(create("A", "A"), "auto-a", "PUBLIC");
        JsonNode source =
                publish(create("Source", "[A](/knowledge/auto-a)"), "auto-source", "PUBLIC");
        drain();
        analysis.retry("123456", id(source));
        var old = claimFor(id(source), "WORKING");
        source = manual(source, List.of());
        analysis.process(old);
        drain();
        assertThat(related(source, false)).isEmpty();
        assertThat(related(source, true)).isEmpty();
        analysis.retry("123456", id(source));
        var published = claimFor(id(source), "PUBLISHED");
        source = command(source, "unpublish", Map.of());
        analysis.process(published);
        drain();
        assertThat(analysis.status("123456", id(source)).jobs())
                .anyMatch(j -> j.scope().equals("PUBLISHED") && j.status().equals("SUPERSEDED"));
        assertThat(
                        mvc.perform(get("/api/public/knowledge-graph"))
                                .andReturn()
                                .getResponse()
                                .getContentAsString())
                .doesNotContain("auto-source");
        assertThat(a).isNotNull();
    }

    @Test
    void metadataRevisionAfterSavingRequeuesTheLatestWorkingInput() throws Exception {
        JsonNode target = publish(create("A", "A"), "auto-a", "PUBLIC");
        JsonNode source = create("Source", "[A](/knowledge/auto-a)");
        var old = claimFor(id(source), "WORKING");
        var updated =
                saveLinks(
                        source,
                        Map.of("prerequisiteArticleIds", List.of(target.get("id").asText())));
        assertThat(updated.get("currentRevisionNumber").asInt()).isGreaterThan(old.inputRevision());
        analysis.process(old);
        drain();
        assertThat(ids(related(source, false))).containsExactly(target.get("id").asText());
        assertThat(analysis.status("123456", id(source)).jobs())
                .anyMatch(
                        j ->
                                j.scope().equals("WORKING")
                                        && j.status().equals("SUCCEEDED")
                                        && j.inputRevision()
                                                == updated.get("currentRevisionNumber").asInt());
    }

    @Test
    void failureRollsBackCandidateReplacementAndLeaseRecoveryIsBounded() throws Exception {
        publish(create("A", "A"), "auto-a", "PUBLIC");
        JsonNode source =
                publish(create("Source", "[A](/knowledge/auto-a)"), "auto-source", "PUBLIC");
        drain();
        analysis.retry("123456", id(source));
        var claim = claimFor(id(source), "PUBLISHED");
        jdbc.sql(
                        "ALTER TABLE automatic_document_connections ADD CONSTRAINT synthetic_failure CHECK(weight<0) NOT VALID")
                .update();
        try {
            assertThatThrownBy(() -> analysis.process(claim)).isInstanceOf(RuntimeException.class);
            analysis.failed(claim);
            assertThat(slugs(related(source, true))).containsExactly("auto-a");
        } finally {
            jdbc.sql("ALTER TABLE automatic_document_connections DROP CONSTRAINT synthetic_failure")
                    .update();
        }
        jdbc.sql(
                        "UPDATE document_connection_jobs SET available_at=now() WHERE document_id=:id AND scope='PUBLISHED'")
                .param("id", id(source))
                .update();
        var recovered = claimFor(id(source), "PUBLISHED");
        analysis.process(claim);
        analysis.process(recovered);
        assertThat(slugs(related(source, true))).containsExactly("auto-a");
        analysis.retry("123456", id(source));
        var expired = claimFor(id(source), "WORKING");
        jdbc.sql(
                        "UPDATE document_connection_jobs SET lease_until=now()-interval '1 second' WHERE document_id=:id AND scope='WORKING'")
                .param("id", id(source))
                .update();
        var replacement = claimFor(id(source), "WORKING");
        assertThat(replacement.claimToken()).isNotEqualTo(expired.claimToken());
        analysis.process(expired);
        jdbc.sql(
                        "UPDATE document_connection_jobs SET attempts=3,lease_until=now()-interval '1 second' WHERE document_id=:id AND scope='WORKING'")
                .param("id", id(source))
                .update();
        drain();
        assertThat(analysis.status("123456", id(source)).jobs())
                .anyMatch(
                        j ->
                                j.scope().equals("WORKING")
                                        && j.status().equals("FAILED")
                                        && j.attempts() == 3);
    }

    @Test
    void concurrentClaimsHaveOneWinnerAndManualRemovalWinsAgainstProcessing() throws Exception {
        JsonNode target = publish(create("A", "A"), "auto-a", "PUBLIC");
        JsonNode source = create("Source", "[A](/knowledge/auto-a)");
        drain();
        analysis.retry("123456", id(source));
        // Leave exactly one source job queued, then start two independent DB transactions.
        jdbc.sql(
                        "UPDATE document_connection_jobs SET status='SUCCEEDED' WHERE document_id<>:id OR scope<>'WORKING'")
                .param("id", id(source))
                .update();
        var executor = java.util.concurrent.Executors.newFixedThreadPool(2);
        try {
            var start = new java.util.concurrent.CountDownLatch(1);
            var first =
                    executor.submit(
                            () -> {
                                start.await();
                                return analysis.claim();
                            });
            var second =
                    executor.submit(
                            () -> {
                                start.await();
                                return analysis.claim();
                            });
            start.countDown();
            var a = first.get(10, java.util.concurrent.TimeUnit.SECONDS);
            var b = second.get(10, java.util.concurrent.TimeUnit.SECONDS);
            assertThat((a == null ? 0 : 1) + (b == null ? 0 : 1)).isEqualTo(1);
            var claim = a == null ? b : a;
            var race = new java.util.concurrent.CountDownLatch(1);
            var processing =
                    executor.submit(
                            () -> {
                                race.await();
                                analysis.process(claim);
                                return true;
                            });
            var editing =
                    executor.submit(
                            () -> {
                                race.await();
                                manual(source, List.of());
                                return true;
                            });
            race.countDown();
            assertThat(processing.get(10, java.util.concurrent.TimeUnit.SECONDS)).isTrue();
            assertThat(editing.get(10, java.util.concurrent.TimeUnit.SECONDS)).isTrue();
            drain();
            assertThat(related(source, false)).isEmpty();
            assertThat(analysis.status("123456", id(source)).evidence())
                    .anyMatch(e -> e.targetDocumentId().equals(id(target)) && e.suppressed());
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void noOpDoesNotReserveAgainAndReservationFailureRollsBackTheSave() throws Exception {
        JsonNode source = create("Source", "Original");
        drain();
        long generation = generation(source);
        source = edit(source, "Source", "Original");
        assertThat(generation(source)).isEqualTo(generation);
        jdbc.sql(
                        "ALTER TABLE document_connection_jobs ADD CONSTRAINT synthetic_reservation_failure CHECK(input_revision<0) NOT VALID")
                .update();
        final JsonNode saved = source;
        try {
            assertThatThrownBy(() -> edit(saved, "Changed", "Different"))
                    .isInstanceOf(Exception.class);
        } finally {
            jdbc.sql(
                            "ALTER TABLE document_connection_jobs DROP CONSTRAINT synthetic_reservation_failure")
                    .update();
        }
        assertThat(current(source).get("title").asText()).isEqualTo("Source");
        assertThat(current(source).get("currentRevisionNumber"))
                .isEqualTo(source.get("currentRevisionNumber"));
    }

    @Test
    void ownerStatusRetryAndBackfillArePrivateCsrfProtectedAndDocumented() throws Exception {
        JsonNode source = create("PRIVATE EVIDENCE", "Private body");
        String path = "/api/workspace/documents/" + id(source) + "/connection-analysis";
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(post(path + "/retry").with(owner())).andExpect(status().isForbidden());
        mvc.perform(post("/api/workspace/connections/backfill").with(owner()))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/workspace/connections/backfill").with(owner()).with(csrf()))
                .andExpect(status().isAccepted());
        String body =
                mvc.perform(get(path).with(owner()))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(body).contains("WORKING").doesNotContain("Private body");
        jdbc.sql("UPDATE documents SET owner_provider_id='different-owner' WHERE id=:id")
                .param("id", id(source))
                .update();
        mvc.perform(get(path).with(owner())).andExpect(status().isNotFound());
        mvc.perform(post(path + "/retry").with(owner()).with(csrf()))
                .andExpect(status().isNotFound());
        String contract =
                mvc.perform(get("/v3/api-docs"))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(contract)
                .contains(
                        "ConnectionAnalysisStatus",
                        "ConnectionAnalysisEvidence",
                        "connection-analysis/retry",
                        "connections/backfill");
    }

    @Test
    void manualOrderAndSixItemBudgetRemainCompatibleWithAutomaticCandidates() throws Exception {
        java.util.ArrayList<JsonNode> targets = new java.util.ArrayList<>();
        StringBuilder body = new StringBuilder();
        for (int i = 0; i < 9; i++) {
            var t = publish(tags(create("Target" + i, "Body"), "shared"), "auto-" + i, "PUBLIC");
            targets.add(t);
            body.append("[target](/knowledge/auto-").append(i).append(") ");
        }
        JsonNode source = tags(create("Source", body.toString()), "shared");
        drain();
        assertThat(related(source, false)).hasSize(6);
        source =
                manual(
                        source,
                        List.of(
                                targets.get(8).get("id").asText(),
                                targets.get(7).get("id").asText()));
        drain();
        assertThat(ids(related(source, false)))
                .containsExactly(
                        targets.get(8).get("id").asText(), targets.get(7).get("id").asText());
        source = publish(source, "auto-source", "PUBLIC");
        drain();
        assertThat(slugs(related(source, true))).containsExactly("auto-8", "auto-7");
    }

    private long generation(JsonNode d) {
        return jdbc.sql(
                        "SELECT generation FROM document_connection_jobs WHERE document_id=:id AND scope='WORKING'")
                .param("id", id(d))
                .query(Long.class)
                .single();
    }

    private ConnectionAnalysisService.Claim claimFor(UUID id, String scope) {
        for (int i = 0; i < 300; i++) {
            var c = analysis.claim();
            assertThat(c).isNotNull();
            if (c.documentId().equals(id) && c.scope().equals(scope)) return c;
            analysis.process(c);
        }
        throw new AssertionError("Expected claim missing");
    }

    private void drain() {
        for (int i = 0; i < 500; i++) {
            var c = analysis.claim();
            if (c == null) return;
            analysis.process(c);
        }
        throw new AssertionError("Queue did not drain");
    }

    private UUID id(JsonNode d) {
        return UUID.fromString(d.get("id").asText());
    }

    private JsonNode current(JsonNode d) throws Exception {
        return mapper.readTree(
                mvc.perform(get("/api/workspace/documents/" + id(d)).with(owner()))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString());
    }

    private JsonNode create(String title, String body) throws Exception {
        return request(
                "/api/workspace/documents",
                Map.of(
                        "type",
                        "KNOWLEDGE",
                        "title",
                        title,
                        "summary",
                        "Synthetic",
                        "contentMarkdown",
                        body,
                        "knowledgeMaturity",
                        "SEED"),
                false,
                201);
    }

    private JsonNode command(JsonNode d, String command, Map<String, Object> extra)
            throws Exception {
        var values = new java.util.HashMap<String, Object>(extra);
        values.put("expectedRevisionNumber", current(d).get("currentRevisionNumber").asInt());
        return request("/api/workspace/documents/" + id(d) + "/" + command, values, false, 200);
    }

    private JsonNode publish(JsonNode d, String slug, String visibility) throws Exception {
        JsonNode published = command(d, "publish", Map.of("slug", slug, "visibility", "PUBLIC"));
        if ("UNLISTED".equals(visibility)) {
            LegacyPublicationFixtures.markDocumentUnlisted(jdbc, id(d).toString());
        }
        return published;
    }

    private JsonNode edit(JsonNode d, String title, String body) throws Exception {
        return request(
                "/api/workspace/documents/" + id(d),
                Map.of(
                        "expectedRevisionNumber",
                        current(d).get("currentRevisionNumber").asInt(),
                        "title",
                        title,
                        "summary",
                        "Synthetic",
                        "contentMarkdown",
                        body,
                        "lifecycle",
                        current(d).get("lifecycle").asText(),
                        "knowledgeMaturity",
                        "SEED"),
                true,
                200);
    }

    private JsonNode tags(JsonNode document, String tag) throws Exception {
        return saveLinks(document, Map.of("tags", List.of(tag)));
    }

    private JsonNode manual(JsonNode document, List<String> targets) throws Exception {
        return saveLinks(document, Map.of("relatedArticleIds", targets));
    }

    private JsonNode saveLinks(JsonNode document, Map<String, Object> links) throws Exception {
        JsonNode record = current(document);
        return request(
                "/api/workspace/documents/" + id(document),
                Map.of(
                        "expectedRevisionNumber", record.path("currentRevisionNumber").asInt(),
                        "title", record.path("title").asText(),
                        "summary", record.path("summary").asText(""),
                        "contentMarkdown", record.path("contentMarkdown").asText(),
                        "lifecycle", record.path("lifecycle").asText(),
                        "links", links),
                true,
                200);
    }

    private JsonNode related(JsonNode d, boolean published) throws Exception {
        String path =
                published
                        ? "/api/public/documents/" + d.get("slug").asText() + "/related"
                        : "/api/workspace/documents/" + id(d) + "/related";
        JsonNode json =
                mapper.readTree(
                        mvc.perform(get(path).with(owner()))
                                .andExpect(status().isOk())
                                .andReturn()
                                .getResponse()
                                .getContentAsString());
        return published ? json : json.get("relatedDocuments");
    }

    private List<String> ids(JsonNode array) {
        return java.util.stream.StreamSupport.stream(array.spliterator(), false)
                .map(n -> n.get("id").asText())
                .toList();
    }

    private List<String> slugs(JsonNode array) {
        return java.util.stream.StreamSupport.stream(array.spliterator(), false)
                .map(n -> n.get("slug").asText())
                .toList();
    }

    private JsonNode request(String path, Map<String, Object> data, boolean update, int expected)
            throws Exception {
        var builder = update ? put(path) : post(path);
        return mapper.readTree(
                mvc.perform(
                                builder.with(owner())
                                        .with(csrf())
                                        .contentType("application/json")
                                        .content(mapper.writeValueAsString(data)))
                        .andExpect(status().is(expected))
                        .andReturn()
                        .getResponse()
                        .getContentAsString());
    }

    private OAuth2LoginRequestPostProcessor owner() {
        return oauth2Login()
                .oauth2User(
                        new org.springframework.security.oauth2.core.user.DefaultOAuth2User(
                                java.util.Set.of(new SimpleGrantedAuthority(OWNER_AUTHORITY)),
                                Map.of("id", 123456L, "login", "synthetic-owner"),
                                "id"));
    }
}
