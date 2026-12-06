package com.imjanghyeog.knowledgeos;

import static com.imjanghyeog.knowledgeos.admin.application.OwnerIdentityPolicy.OWNER_AUTHORITY;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oauth2Login;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.Set;

import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.OAuth2LoginRequestPostProcessor;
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
class DocumentWorkspaceIntegrationTests {

    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcClient jdbcClient;

    @BeforeEach
    void clearDocuments() {
        jdbcClient.sql("DELETE FROM audit_events").update();
        jdbcClient.sql("DELETE FROM document_revisions").update();
        jdbcClient.sql("DELETE FROM documents").update();
    }

    @Test
    void v2MigrationAppliesAndPostgresEnforcesTypeMaturityRule() {
        Integer applied =
                jdbcClient
                        .sql(
                                """
                        SELECT COUNT(*) FROM flyway_schema_history WHERE version = '2' AND success = true
                        """)
                        .query(Integer.class)
                        .single();
        assertThat(applied).isEqualTo(1);

        assertThatThrownBy(
                        () ->
                                jdbcClient
                                        .sql(
                                                """
                        INSERT INTO documents (
                            id, owner_provider_id, document_type, title, content_markdown,
                            lifecycle_status, visibility, knowledge_maturity, current_revision_number,
                            created_at, updated_at
                        ) VALUES (
                            gen_random_uuid(), '123456', 'NOTE', 'Invalid', 'Body',
                            'INBOX', 'PRIVATE', 'SEED', 1, now(), now()
                        )
                        """)
                                        .update())
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void ownerCreatesPrivateDocumentsWithoutWritingHistory() throws Exception {
        MvcResult result = createKnowledge("Transactions");
        String id = JsonTestValues.stringValue(result.getResponse().getContentAsString(), "id");

        mockMvc.perform(get("/api/workspace/documents/{id}", id).with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.type").value("KNOWLEDGE"))
                .andExpect(jsonPath("$.lifecycle").value("DRAFT"))
                .andExpect(jsonPath("$.visibility").value("PRIVATE"))
                .andExpect(jsonPath("$.knowledgeMaturity").value("SEED"))
                .andExpect(jsonPath("$.currentRevisionNumber").value(1));
        mockMvc.perform(get("/api/workspace/documents/{id}/revisions", id).with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void anonymousAndNonOwnerCannotReadPrivateDocument() throws Exception {
        String id =
                JsonTestValues.stringValue(
                        createKnowledge("Private capture").getResponse().getContentAsString(),
                        "id");

        mockMvc.perform(get("/api/workspace/documents/{id}", id))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/workspace/documents/{id}", id).with(nonOwnerLogin()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("OWNER_ACCESS_REQUIRED"));
    }

    @Test
    void ownerTitleSearchTreatsWildcardsLiterallyAndFiltersBeforePagination() throws Exception {
        createKnowledge("Needle %_! draft");
        createKnowledge("Needle ordinary draft");
        String published =
                JsonTestValues.stringValue(
                        createKnowledge("Needle published").getResponse().getContentAsString(),
                        "id");
        mockMvc.perform(
                        post("/api/workspace/documents/{id}/publish", published)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        "{\"expectedRevisionNumber\":1,\"slug\":\"needle-published\",\"visibility\":\"PUBLIC\"}"))
                .andExpect(status().isOk());
        String archived =
                JsonTestValues.stringValue(
                        createKnowledge("Needle archived").getResponse().getContentAsString(),
                        "id");
        markAsHistoricallyArchived(archived);
        jdbcClient
                .sql(
                        """
                INSERT INTO documents (id, owner_provider_id, document_type, title, content_markdown,
                    lifecycle_status, visibility, current_revision_number, created_at, updated_at)
                VALUES (gen_random_uuid(), 'other-owner', 'NOTE', 'Needle %_! foreign', 'PRIVATE MARKER',
                    'INBOX', 'PRIVATE', 1, now(), now())
                """)
                .update();
        mockMvc.perform(
                        get("/api/workspace/documents")
                                .param("archive", "DRAFTS")
                                .param("q", "NEEDLE")
                                .param("size", "1")
                                .param("page", "1")
                                .with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.totalPages").value(2));
        mockMvc.perform(get("/api/workspace/documents").param("q", "%_!").with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].title").value("Needle %_! draft"))
                .andExpect(jsonPath("$.items[0].contentMarkdown").doesNotExist());
        mockMvc.perform(
                        get("/api/workspace/documents?archive=PUBLISHED&q=needle")
                                .with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].lifecycle").value("PUBLISHED"));
        mockMvc.perform(
                        get("/api/workspace/documents?archive=ARCHIVED&q=needle")
                                .with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
        mockMvc.perform(
                        get("/api/workspace/documents")
                                .param("q", "x".repeat(201))
                                .with(ownerLogin()))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/workspace/documents?archive=DRAFTS&q=needle"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(
                        get("/api/workspace/documents?archive=DRAFTS&q=needle")
                                .with(nonOwnerLogin()))
                .andExpect(status().isForbidden());
    }

    @Test
    void ownerListOpenApiExposesOnlyOptionalTitleQueryAndExplicitStates() throws Exception {
        String contract =
                mockMvc.perform(get("/v3/api-docs"))
                        .andExpect(status().isOk())
                        .andExpect(
                                jsonPath(
                                                "$.components.schemas.WorkspaceDocumentSummary.properties.lifecycle")
                                        .exists())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        java.nio.file.Files.createDirectories(java.nio.file.Path.of("build/generated"));
        java.nio.file.Files.writeString(
                java.nio.file.Path.of("build/generated/blog-authoring-openapi.json"), contract);
        assertThat(contract).contains("DRAFTS", "PUBLISHED", "\"name\":\"q\"");
    }

    @Test
    void listIsPaginatedAndArchiveFilterIsExplicit() throws Exception {
        String archivedId =
                JsonTestValues.stringValue(
                        createKnowledge("Archive me").getResponse().getContentAsString(), "id");
        createKnowledge("Active");
        markAsHistoricallyArchived(archivedId);

        mockMvc.perform(
                        get("/api/workspace/documents?archive=ACTIVE&page=0&size=1")
                                .with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(1))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].title").value("Active"))
                .andExpect(jsonPath("$.items[0].contentMarkdown").doesNotExist())
                .andExpect(jsonPath("$.items[0].publishedAt").doesNotExist());
        mockMvc.perform(get("/api/workspace/documents?archive=ARCHIVED").with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].lifecycle").value("ARCHIVED"));
    }

    @Test
    void draftEditAdvancesVersionWithoutHistoryAndRejectsStaleEdits() throws Exception {
        String id =
                JsonTestValues.stringValue(
                        createKnowledge("First").getResponse().getContentAsString(), "id");
        String update =
                """
                {"expectedRevisionNumber":1,"title":"Second","summary":null,
                 "contentMarkdown":"Updated body","lifecycle":"DRAFT","knowledgeMaturity":null,
                 "changeReason":"Clarified"}
                """;
        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(update))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentRevisionNumber").value(2));
        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        update.replace(
                                                "\"expectedRevisionNumber\":1",
                                                "\"expectedRevisionNumber\":2")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentRevisionNumber").value(2));
        mockMvc.perform(get("/api/workspace/documents/{id}/revisions", id).with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(update))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STALE_DOCUMENT_REVISION"));
    }

    @Test
    void historicalArchivesRemainReadOnlyAndTheirCommandsAreGone() throws Exception {
        String id =
                JsonTestValues.stringValue(
                        createKnowledge("Archived article").getResponse().getContentAsString(),
                        "id");
        markAsHistoricallyArchived(id);
        mockMvc.perform(get("/api/workspace/documents/{id}", id).with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lifecycle").value("ARCHIVED"));
        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        """
                                {"expectedRevisionNumber":1,"title":"Blocked","contentMarkdown":"Body",
                                 "lifecycle":"DRAFT"}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DOCUMENT_ARCHIVED"));
        for (String action : java.util.List.of("archive", "restore", "review")) {
            mockMvc.perform(
                            post("/api/workspace/documents/{id}/" + action, id)
                                    .with(ownerLogin())
                                    .with(csrf())
                                    .contentType("application/json")
                                    .content("{\"expectedRevisionNumber\":1}"))
                    .andExpect(status().isNotFound());
        }
    }

    @Test
    void ordinaryUpdateCannotMoveAKnowledgeDraftToReview() throws Exception {
        String id =
                JsonTestValues.stringValue(
                        createKnowledge("Dedicated review").getResponse().getContentAsString(),
                        "id");

        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        """
                            {"expectedRevisionNumber":1,"title":"Dedicated review",
                             "contentMarkdown":"Body","lifecycle":"REVIEW","knowledgeMaturity":"SEED"}
                            """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DOCUMENT_TRANSITION_INVALID"));

        Integer auditCount =
                jdbcClient.sql("SELECT COUNT(*) FROM audit_events").query(Integer.class).single();
        assertThat(auditCount).isZero();
    }

    @Test
    void newDraftNeedsNoLegacyClassificationsAndNoteCreationIsRejected() throws Exception {
        mockMvc.perform(
                        post("/api/workspace/documents")
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        "{\"title\":\"New blog draft\",\"contentMarkdown\":\"Body\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("KNOWLEDGE"))
                .andExpect(jsonPath("$.lifecycle").value("DRAFT"))
                .andExpect(jsonPath("$.knowledgeMaturity").value("SEED"));
        mockMvc.perform(
                        post("/api/workspace/documents")
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        "{\"type\":\"NOTE\",\"title\":\"Old capture\",\"contentMarkdown\":\"Body\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("DOCUMENT_VALIDATION_FAILED"));
    }

    @Test
    void historicNoteAndMaturityRemainReadableWithoutBecomingWritingOptions() throws Exception {
        UUID noteId = UUID.randomUUID();
        jdbcClient
                .sql(
                        """
                        INSERT INTO documents(id, owner_provider_id, document_type, title, content_markdown,
                            lifecycle_status, visibility, current_revision_number, created_at, updated_at)
                        VALUES (:id, '123456', 'NOTE', 'Legacy capture', 'Preserved note', 'INBOX', 'PRIVATE',
                            1, now(), now())
                        """)
                .param("id", noteId)
                .update();
        jdbcClient
                .sql(
                        """
                        INSERT INTO document_revisions(id, document_id, revision_number, title, content_markdown, created_at)
                        VALUES (gen_random_uuid(), :id, 1, 'Legacy capture', 'Preserved note', now())
                        """)
                .param("id", noteId)
                .update();
        mockMvc.perform(get("/api/workspace/documents/{id}", noteId).with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("NOTE"))
                .andExpect(jsonPath("$.lifecycle").value("INBOX"));
        mockMvc.perform(get("/api/workspace/documents/{id}/revisions/1", noteId).with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.contentMarkdown").value("Preserved note"));

        mockMvc.perform(
                        put("/api/workspace/documents/{id}", noteId)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        """
                                {"expectedRevisionNumber":1,"title":"Changed note","contentMarkdown":"Body",
                                 "lifecycle":"INBOX"}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DOCUMENT_TRANSITION_INVALID"));

        String id =
                JsonTestValues.stringValue(
                        createKnowledge("Legacy maturity").getResponse().getContentAsString(),
                        "id");
        jdbcClient
                .sql(
                        "UPDATE documents SET knowledge_maturity='VERIFIED' WHERE id=CAST(:id AS uuid)")
                .param("id", id)
                .update();
        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        """
                                {"expectedRevisionNumber":1,"title":"Edited","contentMarkdown":"Body",
                                 "lifecycle":"DRAFT","knowledgeMaturity":"APPLIED"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.knowledgeMaturity").value("VERIFIED"));
    }

    @Test
    void missingLifecycleIsAValidationFailureInsteadOfAStateConflict() throws Exception {
        String id =
                JsonTestValues.stringValue(
                        createKnowledge("Missing lifecycle").getResponse().getContentAsString(),
                        "id");

        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        """
                            {"expectedRevisionNumber":1,"title":"Invalid","contentMarkdown":"Body",
                             "knowledgeMaturity":null}
                            """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("DOCUMENT_VALIDATION_FAILED"));
    }

    @Test
    void openApiDocumentsWorkspaceContractAndStableErrors() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.components.securitySchemes.ownerSession").exists())
                .andExpect(jsonPath("$.paths['/api/workspace/documents'].post").exists())
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/documents/{documentId}'].put.responses['409']")
                                .exists())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.WorkspaceDocumentPage.properties.totalElements")
                                .exists())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.WorkspaceDocumentSummary.properties.contentMarkdown")
                                .doesNotExist())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.UpdateDocumentRequest.properties.expectedRevisionNumber")
                                .exists());
    }

    private void markAsHistoricallyArchived(String id) {
        jdbcClient
                .sql(
                        """
                        UPDATE documents SET lifecycle_status='ARCHIVED',archived_at=now()
                        WHERE id=CAST(:id AS uuid)
                        """)
                .param("id", id)
                .update();
    }

    private MvcResult createKnowledge(String title) throws Exception {
        return mockMvc.perform(
                        post("/api/workspace/documents")
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        """
                            {"type":"KNOWLEDGE","title":"%s","contentMarkdown":"Body",
                             "knowledgeMaturity":"SEED"}
                            """
                                                .formatted(title)))
                .andExpect(status().isCreated())
                .andReturn();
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
