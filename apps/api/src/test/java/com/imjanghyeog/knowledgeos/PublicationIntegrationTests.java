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

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.imjanghyeog.knowledgeos.article.domain.DocumentLifecycle;
import com.imjanghyeog.knowledgeos.article.domain.DocumentVisibility;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.dao.DataIntegrityViolationException;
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
class PublicationIntegrationTests {

    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcClient jdbcClient;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void clearPublicationData() {
        jdbcClient.sql("DELETE FROM audit_events").update();
        jdbcClient.sql("DELETE FROM document_revisions").update();
        jdbcClient.sql("DELETE FROM documents").update();
    }

    @Test
    void v3MigrationCreatesPublicationConstraintsAndAuditStorage() {
        Integer applied =
                jdbcClient
                        .sql(
                                """
                        SELECT COUNT(*) FROM flyway_schema_history WHERE version = '3' AND success = true
                        """)
                        .query(Integer.class)
                        .single();
        Integer auditTable =
                jdbcClient
                        .sql(
                                """
                        SELECT COUNT(*) FROM information_schema.tables
                        WHERE table_schema = 'public' AND table_name = 'audit_events'
                        """)
                        .query(Integer.class)
                        .single();
        Integer publicationIndexes =
                jdbcClient
                        .sql(
                                """
                        SELECT COUNT(*) FROM pg_indexes
                        WHERE schemaname = 'public'
                          AND indexname IN ('uq_documents_slug', 'idx_documents_public_list')
                        """)
                        .query(Integer.class)
                        .single();

        assertThat(applied).isEqualTo(1);
        assertThat(auditTable).isEqualTo(1);
        assertThat(publicationIndexes).isEqualTo(2);

        insertMatrixDocument(
                "database-unique", DocumentLifecycle.DRAFT, DocumentVisibility.PRIVATE);
        assertThatThrownBy(
                        () ->
                                insertMatrixDocument(
                                        "database-unique",
                                        DocumentLifecycle.REVIEW,
                                        DocumentVisibility.PUBLIC))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(
                        () ->
                                insertMatrixDocument(
                                        "Invalid-Database-Slug",
                                        DocumentLifecycle.DRAFT,
                                        DocumentVisibility.PRIVATE))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void ownerPreviewsPublishesAndUnpublishesWithTextHistory() throws Exception {
        String body =
                "# Safe\n\n[Link](https://example.com)\n\n| Key | Value |\n| --- | --- |\n| a | b |";
        String id = createKnowledge("Public boundary", body);

        MvcResult preview = previewMarkdown(body);

        MvcResult published =
                mockMvc.perform(
                                post("/api/workspace/documents/{id}/publish", id)
                                        .with(ownerLogin())
                                        .with(csrf())
                                        .header("X-Correlation-ID", "publish-correlation")
                                        .contentType("application/json")
                                        .content(
                                                """
                            {"expectedRevisionNumber":1,"slug":"public-boundary","visibility":"PUBLIC",
                             "changeReason":"Privacy review passed"}
                            """))
                        .andExpect(status().isOk())
                        .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                        .andExpect(jsonPath("$.lifecycle").value("PUBLISHED"))
                        .andExpect(jsonPath("$.visibility").value("PUBLIC"))
                        .andExpect(jsonPath("$.currentRevisionNumber").value(2))
                        .andReturn();
        assertThat(JsonTestValues.stringValue(published.getResponse().getContentAsString(), "slug"))
                .isEqualTo("public-boundary");

        MvcResult publicDocument =
                mockMvc.perform(get("/api/public/documents/public-boundary"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.contentMarkdown").doesNotExist())
                        .andExpect(jsonPath("$.id").doesNotExist())
                        .andExpect(jsonPath("$.createdBy").doesNotExist())
                        .andExpect(jsonPath("$.revisionNumber").doesNotExist())
                        .andExpect(jsonPath("$.indexable").value(true))
                        .andExpect(jsonPath("$.renderedHtml").isNotEmpty())
                        .andReturn();
        assertThat(publicDocument.getResponse().getHeader(HttpHeaders.CACHE_CONTROL))
                .contains("public", "no-cache", "must-revalidate");
        assertThat(
                        JsonTestValues.stringValue(
                                preview.getResponse().getContentAsString(), "renderedHtml"))
                .isEqualTo(
                        JsonTestValues.stringValue(
                                publicDocument.getResponse().getContentAsString(), "renderedHtml"));

        mockMvc.perform(get("/api/public/documents?page=0&size=20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].slug").value("public-boundary"))
                .andExpect(jsonPath("$.items[0].revisionNumber").doesNotExist())
                .andExpect(jsonPath("$.items[0].renderedHtml").doesNotExist());

        Map<String, Object> revision =
                jdbcClient
                        .sql(
                                """
                        SELECT revision_number, title, change_reason
                        FROM document_revisions WHERE document_id = CAST(:id AS UUID) AND revision_number = 2
                        """)
                        .param("id", id)
                        .query()
                        .singleRow();
        assertThat(revision)
                .containsEntry("revision_number", 2)
                .containsEntry("change_reason", "Privacy review passed");

        mockMvc.perform(
                        post("/api/workspace/documents/{id}/unpublish", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .header("X-Correlation-ID", "unpublish-correlation")
                                .contentType("application/json")
                                .content(
                                        """
                            {"expectedRevisionNumber":2,"changeReason":"Needs another review"}
                            """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lifecycle").value("DRAFT"))
                .andExpect(jsonPath("$.visibility").value("PRIVATE"))
                .andExpect(jsonPath("$.slug").value("public-boundary"))
                .andExpect(jsonPath("$.currentRevisionNumber").value(3));

        mockMvc.perform(get("/api/public/documents/public-boundary"))
                .andExpect(status().isNotFound())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.code").value("PUBLIC_DOCUMENT_NOT_FOUND"));
        mockMvc.perform(get("/api/public/documents"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        assertThat(
                        jdbcClient
                                .sql("SELECT count(*) FROM audit_events")
                                .query(Integer.class)
                                .single())
                .isZero();
    }

    @Test
    void rejectsNewLinkOnlyPublicationAndHidesLegacySnapshots() throws Exception {
        String id = createKnowledge("Legacy link only", "Historical body");
        mockMvc.perform(
                        post("/api/workspace/documents/{id}/publish", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        objectMapper.writeValueAsString(
                                                Map.of(
                                                        "expectedRevisionNumber",
                                                        1,
                                                        "slug",
                                                        "unlisted-knowledge",
                                                        "visibility",
                                                        "UNLISTED"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PUBLICATION_VALIDATION_FAILED"));
        publish(id, 1, "unlisted-knowledge", "PUBLIC");
        LegacyPublicationFixtures.markDocumentUnlisted(jdbcClient, id);

        mockMvc.perform(get("/api/public/documents/unlisted-knowledge"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/public/documents"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        mockMvc.perform(get("/api/workspace/documents/{id}", id).with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.contentMarkdown").value("Historical body"))
                .andExpect(jsonPath("$.visibility").value("UNLISTED"));
    }

    @Test
    void publicQueriesDoNotExposeANoteEvenIfItsStoredFlagsLookPublished() throws Exception {
        jdbcClient
                .sql(
                        """
                        INSERT INTO documents (
                            id, owner_provider_id, document_type, title, slug, content_markdown,
                            lifecycle_status, visibility, knowledge_maturity, current_revision_number,
                            created_at, updated_at, published_at
                        ) VALUES (
                            :id, '123456', 'NOTE', 'Not public knowledge', 'published-note', 'Body',
                            'PUBLISHED', 'PUBLIC', NULL, 1, now(), now(), now()
                        )
                        """)
                .param("id", UUID.randomUUID())
                .update();

        mockMvc.perform(get("/api/public/documents/published-note"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PUBLIC_DOCUMENT_NOT_FOUND"));
        mockMvc.perform(get("/api/public/documents"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        mockMvc.perform(get("/api/public/documents").param("q", "Not public knowledge"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @ParameterizedTest(name = "{0} + {1}: public={2}")
    @MethodSource("visibilityMatrix")
    void publicQueriesEnforceTheFullLifecycleVisibilityMatrix(
            DocumentLifecycle lifecycle, DocumentVisibility visibility, boolean visible)
            throws Exception {
        String slug =
                "matrix-" + lifecycle.name().toLowerCase() + "-" + visibility.name().toLowerCase();
        insertMatrixDocument(slug, lifecycle, visibility);
        jdbcClient
                .sql(
                        "UPDATE documents SET content_markdown = 'Body search marker' WHERE slug = :slug")
                .param("slug", slug)
                .update();
        copyFixtureSnapshot(slug);

        MvcResult direct = mockMvc.perform(get("/api/public/documents/{slug}", slug)).andReturn();
        assertThat(direct.getResponse().getStatus()).isEqualTo(visible ? 200 : 404);
        var projection = objectMapper.readTree(direct.getResponse().getContentAsString());
        if (visible) {
            assertThat(projection.path("commentTerm").asText()).matches("knowledge-[0-9a-f]{64}");
        } else {
            assertThat(
                            projection.path("commentTerm").isMissingNode()
                                    || projection.path("commentTerm").isNull())
                    .isTrue();
        }
        mockMvc.perform(get("/api/public/documents"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(visible ? 1 : 0));
        for (String query : new String[] {"Matrix", "Body search marker"}) {
            mockMvc.perform(get("/api/public/documents").param("q", query))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalElements").value(visible ? 1 : 0));
        }
    }

    @Test
    void missingPrivateAndDraftSlugsReturnTheSamePublicNotFoundShape() throws Exception {
        insertMatrixDocument(
                "private-published", DocumentLifecycle.PUBLISHED, DocumentVisibility.PRIVATE);
        insertMatrixDocument("public-draft", DocumentLifecycle.DRAFT, DocumentVisibility.PUBLIC);

        String missing = publicNotFoundBody("does-not-exist");
        String privateBody = publicNotFoundBody("private-published");
        String draftBody = publicNotFoundBody("public-draft");

        assertThat(privateBody).isEqualTo(missing);
        assertThat(draftBody).isEqualTo(missing);
        assertThat(missing).contains("\"code\":\"PUBLIC_DOCUMENT_NOT_FOUND\"");
    }

    @Test
    void maliciousMarkdownPreviewAndPublicOutputAreEquivalentAndNonExecutable() throws Exception {
        String body =
                """
                # Security

                <script>alert(1)</script>
                [unsafe](javascript:alert(2))
                ![tracker](https://tracker.example/pixel.gif)
                [safe](https://example.com)

                ```html
                <img src=x onerror=alert(3)>
                ```
                """;
        String id = createKnowledge("Markdown security", body);
        MvcResult preview = previewMarkdown(body);
        publish(id, 1, "markdown-security", "PUBLIC");
        MvcResult publicResult =
                mockMvc.perform(get("/api/public/documents/markdown-security"))
                        .andExpect(status().isOk())
                        .andReturn();

        String previewHtml =
                JsonTestValues.stringValue(
                        preview.getResponse().getContentAsString(), "renderedHtml");
        String publicHtml =
                JsonTestValues.stringValue(
                        publicResult.getResponse().getContentAsString(), "renderedHtml");
        assertThat(publicHtml)
                .isEqualTo(previewHtml)
                .doesNotContain("<script", "<img", "href=\"javascript:")
                .contains("tracker", "rel=\"nofollow noopener noreferrer\"");
    }

    @Test
    void publicationIsOwnerOnlyAndValidatesSlugStateAndUniqueness() throws Exception {
        String first = createKnowledge("First", "Body");

        mockMvc.perform(
                        post("/api/workspace/documents/{id}/publish", first)
                                .contentType("application/json")
                                .content(
                                        """
                            {"expectedRevisionNumber":1,"slug":"first","visibility":"PUBLIC"}
                            """))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(
                        post("/api/workspace/documents/{id}/publish", first)
                                .with(nonOwnerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        """
                            {"expectedRevisionNumber":1,"slug":"first","visibility":"PUBLIC"}
                            """))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("OWNER_ACCESS_REQUIRED"));
        mockMvc.perform(
                        post("/api/workspace/documents/{id}/publish", first)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        """
                            {"expectedRevisionNumber":1,"slug":"Invalid Slug","visibility":"PUBLIC"}
                            """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PUBLICATION_VALIDATION_FAILED"));
        mockMvc.perform(
                        post("/api/workspace/documents/{id}/publish", first)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        """
                            {"expectedRevisionNumber":1,"slug":"first","visibility":"PRIVATE"}
                            """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PUBLICATION_VALIDATION_FAILED"));
        publish(first, 1, "first", "PUBLIC");

        String second = createKnowledge("Second", "Body");
        mockMvc.perform(
                        post("/api/workspace/documents/{id}/publish", second)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        """
                            {"expectedRevisionNumber":1,"slug":"first","visibility":"PUBLIC"}
                            """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SLUG_ALREADY_EXISTS"));
    }

    @Test
    void publicationContractDocumentsSeparateWorkspaceAndPublicDtos() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.info.version").value("0.3.1"))
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/documents/{documentId}/publication-preview'].post")
                                .doesNotExist())
                .andExpect(
                        jsonPath("$.paths['/api/workspace/documents/{documentId}/publish'].post")
                                .exists())
                .andExpect(jsonPath("$.paths['/api/public/documents/{slug}'].get").exists())
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/public/documents'].get.parameters[?(@.name == 'q')].required")
                                .value(org.hamcrest.Matchers.contains(false)))
                .andExpect(
                        jsonPath("$.paths['/api/public/documents'].get.responses['400']").exists())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.PublicKnowledgeDocument.properties.commentTerm.pattern")
                                .value("^knowledge-[0-9a-f]{64}$"))
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.PublicKnowledgeSummary.properties.commentTerm")
                                .doesNotExist())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.PublicKnowledgeDocument.properties.documentId")
                                .doesNotExist())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.PublicKnowledgeDocument.properties.contentMarkdown")
                                .doesNotExist())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.WorkspaceDocument.properties.publicationReviewed")
                                .doesNotExist())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.WorkspaceDocument.properties.publishedRevisionNumber")
                                .exists())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.WorkspaceDocument.properties.hasUnpublishedChanges")
                                .doesNotExist())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.PublicKnowledgeDocument.properties.indexable")
                                .exists())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.PublicKnowledgeSummary.properties.renderedHtml")
                                .doesNotExist());
    }

    @Test
    void searchMatchesTitleAndBodyAsLiteralCaseInsensitiveSubstrings() throws Exception {
        insertMatrixDocument(
                "search-title", DocumentLifecycle.PUBLISHED, DocumentVisibility.PUBLIC);
        insertMatrixDocument(
                "search-summary", DocumentLifecycle.PUBLISHED, DocumentVisibility.PUBLIC);
        jdbcClient
                .sql("UPDATE documents SET title = :title WHERE slug = 'search-title'")
                .param("title", "한글 PostgreSQL 100%_!\\ sample")
                .update();
        jdbcClient
                .sql(
                        "UPDATE documents SET title = 'Other', content_markdown = '한글 PostgreSQL guide' "
                                + "WHERE slug = 'search-summary'")
                .update();
        copyFixtureSnapshot("search-title");
        copyFixtureSnapshot("search-summary");
        for (String term : new String[] {" 한글 ", "POSTGRESQL", "postgresql"}) {
            mockMvc.perform(get("/api/public/documents").param("q", term))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalElements").value(2))
                    .andExpect(jsonPath("$.items[0].contentMarkdown").doesNotExist());
        }
        for (String term : new String[] {"%", "_", "!", "\\", "100%_!\\"}) {
            mockMvc.perform(get("/api/public/documents").param("q", term))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalElements").value(1))
                    .andExpect(jsonPath("$.items[0].slug").value("search-title"));
        }
        for (String term : new String[] {"search-title", "' OR 1=1 --", "missing"}) {
            mockMvc.perform(get("/api/public/documents").param("q", term))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalElements").value(0));
        }
    }

    @Test
    void searchIndexMigrationInstallsTrigramExtensionAndValidIndexes() {
        assertThat(
                        jdbcClient
                                .sql(
                                        "SELECT count(*) FROM flyway_schema_history "
                                                + "WHERE version='21' AND success=true")
                                .query(Integer.class)
                                .single())
                .isEqualTo(1);
        assertThat(
                        jdbcClient
                                .sql("SELECT count(*) FROM pg_extension WHERE extname='pg_trgm'")
                                .query(Integer.class)
                                .single())
                .isEqualTo(1);
        assertThat(
                        jdbcClient
                                .sql(
                                        """
                SELECT count(*) FROM pg_index i
                JOIN pg_class c ON c.oid=i.indexrelid
                JOIN pg_class t ON t.oid=i.indrelid
                JOIN pg_namespace n ON n.oid=t.relnamespace
                WHERE n.nspname='public' AND t.relname='published_document_snapshots'
                  AND c.relname IN ('idx_published_snapshots_public_title_trgm',
                                    'idx_published_snapshots_public_body_trgm')
                  AND i.indisvalid AND i.indisready
                """)
                                .query(Integer.class)
                                .single())
                .isEqualTo(2);
    }

    @Test
    void bodyOnlySearchKeepsSummaryProjectionAndEscapesLiteralSymbols() throws Exception {
        insertMatrixDocument("body-only", DocumentLifecycle.PUBLISHED, DocumentVisibility.PUBLIC);
        insertMatrixDocument("body-decoy", DocumentLifecycle.PUBLISHED, DocumentVisibility.PUBLIC);
        jdbcClient
                .sql(
                        "UPDATE documents SET title='Backup guide', summary='Overview only', "
                                + "content_markdown=:body WHERE slug='body-only'")
                .param("body", "한글 PostgreSQL pg_dump 100%_!\\ C++ C# .NET")
                .update();
        jdbcClient
                .sql(
                        "UPDATE documents SET title='Different guide', summary='Different overview', "
                                + "content_markdown='pgXdump 100abcdef' WHERE slug='body-decoy'")
                .update();
        copyFixtureSnapshot("body-only");
        copyFixtureSnapshot("body-decoy");
        for (String term :
                new String[] {
                    " pg_dump ", "POSTGRESQL", "한글", "%", "_", "!", "\\", "C++", "C#", ".NET"
                }) {
            mockMvc.perform(get("/api/public/documents").param("q", term))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalElements").value(1))
                    .andExpect(jsonPath("$.items[0].slug").value("body-only"))
                    .andExpect(jsonPath("$.items[0].summary").value("Overview only"))
                    .andExpect(jsonPath("$.items[0].contentMarkdown").doesNotExist());
        }
    }

    @Test
    void summaryOnlyTermsDoNotMatchPublishedSearch() throws Exception {
        insertMatrixDocument(
                "summary-only", DocumentLifecycle.PUBLISHED, DocumentVisibility.PUBLIC);
        jdbcClient
                .sql(
                        "UPDATE documents SET title='Guide', summary='summaryneedle', "
                                + "content_markdown='Unrelated text' WHERE slug='summary-only'")
                .update();
        copyFixtureSnapshot("summary-only");
        mockMvc.perform(get("/api/public/documents").param("q", "summaryneedle"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0))
                .andExpect(jsonPath("$.items").isEmpty());
    }

    @Test
    void bodySearchWithTagKeepsStablePagesAndExplicitCount() throws Exception {
        jdbcClient
                .sql(
                        "INSERT INTO tags(normalized_name, display_name) VALUES ('backup', 'Backup') "
                                + "ON CONFLICT DO NOTHING")
                .update();
        for (int number = 1; number <= 4; number++) {
            String slug = "body-page-" + number;
            insertMatrixDocument(slug, DocumentLifecycle.PUBLISHED, DocumentVisibility.PUBLIC);
            jdbcClient
                    .sql(
                            "UPDATE documents SET title='Guide', content_markdown='bodyneedle', "
                                    + "published_at=CAST(:publishedAt AS timestamptz) WHERE slug=:slug")
                    .param("publishedAt", "2026-09-0" + number + "T00:00:00Z")
                    .param("slug", slug)
                    .update();
            copyFixtureSnapshot(slug);
            if (number <= 3) {
                jdbcClient
                        .sql(
                                "INSERT INTO document_tags(document_id, normalized_name) "
                                        + "SELECT id, 'backup' FROM documents WHERE slug=:slug")
                        .param("slug", slug)
                        .update();
            }
        }
        for (int page = 0; page < 3; page++) {
            mockMvc.perform(
                            get("/api/public/documents")
                                    .param("q", "bodyneedle")
                                    .param("tag", "backup")
                                    .param("size", "1")
                                    .param("page", Integer.toString(page)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalElements").value(3))
                    .andExpect(jsonPath("$.totalPages").value(3))
                    .andExpect(jsonPath("$.items[0].slug").value("body-page-" + (3 - page)));
        }
        mockMvc.perform(
                        get("/api/public/documents")
                                .param("q", "bodyneedle")
                                .param("tag", "backup")
                                .param("size", "1")
                                .param("page", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.items").isEmpty());
    }

    @Test
    void searchPreservesPaginationStableOrderingAndEmptyCompatibility() throws Exception {
        for (int number = 1; number <= 3; number++) {
            String slug = "search-page-" + number;
            insertMatrixDocument(slug, DocumentLifecycle.PUBLISHED, DocumentVisibility.PUBLIC);
            jdbcClient
                    .sql(
                            "UPDATE documents SET published_at = '2026-09-01T00:00:00Z' WHERE slug = :slug")
                    .param("slug", slug)
                    .update();
            copyFixtureSnapshot(slug);
        }
        insertMatrixDocument(
                "hidden-private", DocumentLifecycle.PUBLISHED, DocumentVisibility.PRIVATE);
        insertMatrixDocument(
                "hidden-unlisted", DocumentLifecycle.PUBLISHED, DocumentVisibility.UNLISTED);
        insertMatrixDocument("hidden-draft", DocumentLifecycle.DRAFT, DocumentVisibility.PUBLIC);
        mockMvc.perform(get("/api/public/documents").param("q", "Matrix").param("size", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.totalPages").value(3))
                .andExpect(jsonPath("$.items[0].slug").value("search-page-3"));
        mockMvc.perform(
                        get("/api/public/documents")
                                .param("q", "Matrix")
                                .param("size", "1")
                                .param("page", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].slug").value("search-page-2"));
        mockMvc.perform(get("/api/public/documents").param("q", "Matrix").param("page", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isEmpty());
        String withoutQuery =
                mockMvc.perform(get("/api/public/documents"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        for (String term : new String[] {"", " \t\n "}) {
            assertThat(
                            mockMvc.perform(get("/api/public/documents").param("q", term))
                                    .andExpect(status().isOk())
                                    .andReturn()
                                    .getResponse()
                                    .getContentAsString())
                    .isEqualTo(withoutQuery);
        }
    }

    @Test
    void searchValidationDoesNotEchoOrLogSensitiveTerms(CapturedOutput output) throws Exception {
        String marker = "private-search-marker-do-not-record-";
        String response =
                mockMvc.perform(get("/api/public/documents").param("q", marker + "x".repeat(201)))
                        .andExpect(status().isBadRequest())
                        .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                        .andExpect(jsonPath("$.code").value("PUBLICATION_VALIDATION_FAILED"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        mockMvc.perform(get("/api/public/documents").param("q", marker))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        mockMvc.perform(get("/api/public/documents").param("q", "  " + "x".repeat(200) + "  "))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/public/documents").param("q", "prefix\0suffix"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PUBLICATION_VALIDATION_FAILED"));
        assertThat(response).doesNotContain(marker);
        assertThat(output.getAll()).doesNotContain(marker);
        mockMvc.perform(get("/api/public/documents").param("q", "ok").param("page", "-1"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/public/documents").param("q", "ok").param("size", "101"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void unpublishingRemovesSearchResultsImmediately() throws Exception {
        String id = createKnowledge("Searchable published concept", "Body");
        publish(id, 1, "searchable-concept", "PUBLIC");
        mockMvc.perform(get("/api/public/documents").param("q", "Searchable"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
        mockMvc.perform(
                        post("/api/workspace/documents/{id}/unpublish", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content("{\"expectedRevisionNumber\":2}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/public/documents").param("q", "Searchable"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void savingPublicArticleUpdatesItsContentAndLinksAndRestoringChangesOnlyTheText()
            throws Exception {
        String id = createKnowledge("Unpublished title", "Unpublished body");
        String related = createKnowledge("Related title", "Related body");
        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        """
                                        {"expectedRevisionNumber":1,"title":"Original public title",
                                         "contentMarkdown":"Original public body","lifecycle":"DRAFT"}
                                        """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentRevisionNumber").value(2));
        mockMvc.perform(get("/api/workspace/documents/{id}/revisions", id).with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        mockMvc.perform(get("/api/public/documents").param("q", "Original public title"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        publish(id, 2, "snapshot-stable", "PUBLIC");
        publish(related, 1, "linked-article", "PUBLIC");

        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        objectMapper.writeValueAsString(
                                                Map.of(
                                                        "expectedRevisionNumber", 3,
                                                        "title", "Updated public title",
                                                        "summary", "Updated summary",
                                                        "contentMarkdown", "Updated public body",
                                                        "lifecycle", "PUBLISHED",
                                                        "links",
                                                                Map.of(
                                                                        "tags",
                                                                                List.of(
                                                                                        "combined-save"),
                                                                        "relatedArticleIds",
                                                                                List.of(related),
                                                                        "visualIds", List.of(),
                                                                        "seriesIds", List.of())))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentRevisionNumber").value(4))
                .andExpect(jsonPath("$.publishedRevisionNumber").value(4));
        mockMvc.perform(get("/api/public/documents/snapshot-stable"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Updated public title"));
        mockMvc.perform(get("/api/public/documents/snapshot-stable/tags"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].normalizedName").value("combined-save"));
        mockMvc.perform(get("/api/public/documents/snapshot-stable/related"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].slug").value("linked-article"));

        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        """
                                        {"expectedRevisionNumber":4,"title":"Updated public title",
                                         "summary":"Updated summary","contentMarkdown":"Updated public body",
                                         "lifecycle":"PUBLISHED","articleSection":"DICTIONARY",
                                         "links":{"tags":["links-only"]}}
                                        """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentRevisionNumber").value(5));
        mockMvc.perform(get("/api/workspace/documents/{id}/revisions", id).with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.items[0].revisionNumber").value(4));
        mockMvc.perform(get("/api/workspace/documents/{id}/revisions/3", id).with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Original public title"))
                .andExpect(jsonPath("$.lifecycle").doesNotExist())
                .andExpect(jsonPath("$.visibility").doesNotExist())
                .andExpect(jsonPath("$.createdBy").doesNotExist());

        mockMvc.perform(
                        post("/api/workspace/documents/{id}/revisions/3/restore", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content("{\"expectedRevisionNumber\":5}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentRevisionNumber").value(6));
        mockMvc.perform(get("/api/public/documents/snapshot-stable"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Original public title"))
                .andExpect(jsonPath("$.articleSection").value("DICTIONARY"));
        mockMvc.perform(get("/api/public/documents/snapshot-stable/tags"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].normalizedName").value("links-only"));

        assertThat(
                        jdbcClient
                                .sql(
                                        """
                        SELECT revision_number FROM document_revisions
                        WHERE document_id=CAST(:id AS uuid) ORDER BY revision_number
                        """)
                                .param("id", id)
                                .query(Integer.class)
                                .list())
                .containsExactly(3, 4, 6);
        assertThat(
                        jdbcClient
                                .sql("SELECT COUNT(*) FROM published_document_snapshots")
                                .query(Integer.class)
                                .single())
                .isZero();
        assertThat(
                        jdbcClient
                                .sql(
                                        """
                        SELECT COUNT(*) FROM audit_events
                        WHERE event_type = 'DOCUMENT_PUBLISHED' AND target_id = CAST(:id AS uuid)
                        """)
                                .param("id", id)
                                .query(Integer.class)
                                .single())
                .isZero();
    }

    @Test
    void invalidRelatedArticleRollsBackThePublicEditAndHistory() throws Exception {
        String id = createKnowledge("Retained public title", "Retained public body");
        publish(id, 1, "rollback-snapshot", "PUBLIC");
        UUID documentId = UUID.fromString(id);
        String documentBefore =
                jdbcClient
                        .sql("SELECT row_to_json(d)::text FROM documents d WHERE id=:id")
                        .param("id", documentId)
                        .query(String.class)
                        .single();
        var revisionsBefore =
                jdbcClient
                        .sql("SELECT row_to_json(r)::text FROM document_revisions r ORDER BY id")
                        .query(String.class)
                        .list();
        var auditBefore =
                jdbcClient
                        .sql("SELECT row_to_json(a)::text FROM audit_events a ORDER BY id")
                        .query(String.class)
                        .list();

        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        objectMapper.writeValueAsString(
                                                Map.of(
                                                        "expectedRevisionNumber", 2,
                                                        "title", "Rejected replacement",
                                                        "contentMarkdown",
                                                                "Rejected replacement body",
                                                        "lifecycle", "PUBLISHED",
                                                        "links",
                                                                Map.of(
                                                                        "relatedArticleIds",
                                                                        List.of(
                                                                                UUID
                                                                                        .randomUUID()))))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("DOCUMENT_VALIDATION_FAILED"));

        assertThat(
                        jdbcClient
                                .sql("SELECT row_to_json(d)::text FROM documents d WHERE id=:id")
                                .param("id", documentId)
                                .query(String.class)
                                .single())
                .isEqualTo(documentBefore);
        assertThat(
                        jdbcClient
                                .sql(
                                        "SELECT row_to_json(r)::text FROM document_revisions r ORDER BY id")
                                .query(String.class)
                                .list())
                .isEqualTo(revisionsBefore);
        assertThat(
                        jdbcClient
                                .sql("SELECT row_to_json(a)::text FROM audit_events a ORDER BY id")
                                .query(String.class)
                                .list())
                .isEqualTo(auditBefore);
        mockMvc.perform(get("/api/public/documents/rollback-snapshot"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Retained public title"));
        mockMvc.perform(get("/api/public/documents").param("q", "Retained public title"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
        mockMvc.perform(get("/api/public/documents").param("q", "Rejected replacement"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void simultaneousFirstPublicationHasOneWinnerAndOneTextRevision() throws Exception {
        String id = createKnowledge("Concurrency", "Original body");
        java.util.concurrent.CountDownLatch start = new java.util.concurrent.CountDownLatch(1);
        try (java.util.concurrent.ExecutorService executor =
                java.util.concurrent.Executors.newFixedThreadPool(2)) {
            java.util.List<java.util.concurrent.Future<Integer>> results =
                    new java.util.ArrayList<>();
            for (int attempt = 0; attempt < 2; attempt++) {
                results.add(
                        executor.submit(
                                () -> {
                                    start.await();
                                    return mockMvc.perform(
                                                    post(
                                                                    "/api/workspace/documents/{id}/publish",
                                                                    id)
                                                            .with(ownerLogin())
                                                            .with(csrf())
                                                            .contentType("application/json")
                                                            .content(
                                                                    objectMapper.writeValueAsString(
                                                                            Map.of(
                                                                                    "expectedRevisionNumber",
                                                                                    1,
                                                                                    "slug",
                                                                                    "concurrent-snapshot",
                                                                                    "visibility",
                                                                                    "PUBLIC"))))
                                            .andReturn()
                                            .getResponse()
                                            .getStatus();
                                }));
            }
            start.countDown();
            assertThat(
                            java.util.List.of(
                                    results.get(0).get(15, java.util.concurrent.TimeUnit.SECONDS),
                                    results.get(1).get(15, java.util.concurrent.TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        }
        mockMvc.perform(get("/api/public/documents/concurrent-snapshot"))
                .andExpect(status().isOk());
        assertThat(
                        jdbcClient
                                .sql(
                                        "SELECT count(*) FROM document_revisions WHERE document_id=:id AND revision_number=2")
                                .param("id", UUID.fromString(id))
                                .query(Integer.class)
                                .single())
                .isEqualTo(1);
    }

    @Test
    void articleSectionEditsArePublicImmediatelyAndLaterSavesRetainTheSection() throws Exception {
        String id = createKnowledge("Section article", "Original body");
        mockMvc.perform(get("/api/workspace/documents/{id}", id).with(ownerLogin()))
                .andExpect(jsonPath("$.articleSection").value("JOURNAL"));
        publish(id, 1, "section-article", "PUBLIC");
        String firstPublished =
                jdbcClient
                        .sql("SELECT published_at::text FROM documents WHERE id=:id")
                        .param("id", UUID.fromString(id))
                        .query(String.class)
                        .single();
        String update =
                "{\"expectedRevisionNumber\":2,\"title\":\"Section article\",\"contentMarkdown\":\"Original body\",\"lifecycle\":\"PUBLISHED\",\"knowledgeMaturity\":\"SEED\",\"articleSection\":\"DICTIONARY\"}";
        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(update))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentRevisionNumber").value(3));
        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(update))
                .andExpect(status().isConflict());
        mockMvc.perform(get("/api/public/documents/section-article"))
                .andExpect(jsonPath("$.articleSection").value("DICTIONARY"));
        mockMvc.perform(get("/api/public/documents").param("section", "DICTIONARY"))
                .andExpect(jsonPath("$.totalElements").value(1));
        mockMvc.perform(
                        put("/api/workspace/documents/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        "{\"expectedRevisionNumber\":3,\"title\":\"Section article revised\",\"contentMarkdown\":\"Original body\",\"lifecycle\":\"PUBLISHED\",\"knowledgeMaturity\":\"SEED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.articleSection").value("DICTIONARY"));
        assertThat(
                        jdbcClient
                                .sql("SELECT published_at::text FROM documents WHERE id=:id")
                                .param("id", UUID.fromString(id))
                                .query(String.class)
                                .single())
                .isEqualTo(firstPublished);
    }

    private String createKnowledge(String title, String body) throws Exception {
        String json =
                objectMapper.writeValueAsString(
                        Map.of(
                                "type",
                                "KNOWLEDGE",
                                "title",
                                title,
                                "contentMarkdown",
                                body,
                                "knowledgeMaturity",
                                "SEED"));
        MvcResult result =
                mockMvc.perform(
                                post("/api/workspace/documents")
                                        .with(ownerLogin())
                                        .with(csrf())
                                        .contentType("application/json")
                                        .content(json))
                        .andExpect(status().isCreated())
                        .andReturn();
        return JsonTestValues.stringValue(result.getResponse().getContentAsString(), "id");
    }

    private MvcResult previewMarkdown(String body) throws Exception {
        return mockMvc.perform(
                        post("/api/workspace/markdown-preview")
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        objectMapper.writeValueAsString(
                                                Map.of("contentMarkdown", body))))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.renderingPolicyVersion").value("commonmark-blog-v3"))
                .andReturn();
    }

    @Test
    void discussionTermSurvivesSlugMigrationAndDisappearsWhenPublicationIsWithdrawn()
            throws Exception {
        insertMatrixDocument(
                "discussion-original", DocumentLifecycle.PUBLISHED, DocumentVisibility.PUBLIC);
        String id =
                jdbcClient
                        .sql("SELECT id FROM documents WHERE slug='discussion-original'")
                        .query(UUID.class)
                        .single()
                        .toString();
        String before =
                mockMvc.perform(get("/api/public/documents/discussion-original"))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        String term = objectMapper.readTree(before).path("commentTerm").asText();
        assertThat(term).matches("knowledge-[0-9a-f]{64}");
        assertThat(before).doesNotContain(id);
        mockMvc.perform(get("/api/public/documents"))
                .andExpect(jsonPath("$.items[0].commentTerm").doesNotExist());
        mockMvc.perform(get("/api/public/documents").param("q", "Matrix"))
                .andExpect(jsonPath("$.items[0].commentTerm").doesNotExist());

        // Ordinary publish rejects slug changes. Simulate a future controlled slug migration while
        // keeping the ID.
        jdbcClient
                .sql("UPDATE documents SET slug='discussion-migrated' WHERE id=CAST(:id AS uuid)")
                .param("id", id)
                .update();
        jdbcClient
                .sql(
                        "UPDATE published_document_snapshots SET slug='discussion-migrated' WHERE document_id=CAST(:id AS uuid)")
                .param("id", id)
                .update();
        mockMvc.perform(get("/api/public/documents/discussion-original"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/public/documents/discussion-migrated"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.commentTerm").value(term));
        jdbcClient
                .sql("UPDATE documents SET visibility='UNLISTED' WHERE id=CAST(:id AS uuid)")
                .param("id", id)
                .update();
        jdbcClient
                .sql(
                        "UPDATE published_document_snapshots SET visibility='UNLISTED' WHERE document_id=CAST(:id AS uuid)")
                .param("id", id)
                .update();
        mockMvc.perform(get("/api/public/documents/discussion-migrated"))
                .andExpect(status().isNotFound());
        jdbcClient
                .sql(
                        "UPDATE documents SET lifecycle_status='DRAFT', visibility='PRIVATE' WHERE id=CAST(:id AS uuid)")
                .param("id", id)
                .update();
        String withdrawn = publicNotFoundBody("discussion-migrated");
        assertThat(withdrawn).isEqualTo(publicNotFoundBody("missing-discussion"));
        assertThat(withdrawn).doesNotContain(term, id);
    }

    private void publish(String id, int expectedRevision, String slug, String visibility)
            throws Exception {
        String json =
                objectMapper.writeValueAsString(
                        Map.of(
                                "expectedRevisionNumber", expectedRevision,
                                "slug", slug,
                                "visibility", visibility));
        mockMvc.perform(
                        post("/api/workspace/documents/{id}/publish", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(json))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lifecycle").value("PUBLISHED"));
    }

    private void insertMatrixDocument(
            String slug, DocumentLifecycle lifecycle, DocumentVisibility visibility) {
        jdbcClient
                .sql(
                        """
                        INSERT INTO documents (
                            id, owner_provider_id, document_type, title, slug, content_markdown,
                            lifecycle_status, visibility, knowledge_maturity, current_revision_number,
                            created_at, updated_at, published_at, archived_at
                        ) VALUES (
                            :id, '123456', 'KNOWLEDGE', :title, :slug, 'Synthetic body',
                            :lifecycle, :visibility, 'SEED', 1, now(), now(),
                            CASE WHEN :lifecycle = 'PUBLISHED' THEN now() ELSE NULL END,
                            CASE WHEN :lifecycle = 'ARCHIVED' THEN now() ELSE NULL END
                        )
                        """)
                .param(
                        "id",
                        slug.startsWith("search-page-")
                                ? UUID.fromString(
                                        "00000000-0000-0000-0000-00000000000"
                                                + slug.charAt(slug.length() - 1))
                                : UUID.randomUUID())
                .param("title", "Matrix " + slug)
                .param("slug", slug)
                .param("lifecycle", lifecycle.name())
                .param("visibility", visibility.name())
                .update();
        copyFixtureSnapshot(slug);
    }

    private void copyFixtureSnapshot(String slug) {
        jdbcClient
                .sql("DELETE FROM published_document_snapshots WHERE slug = :slug")
                .param("slug", slug)
                .update();
        jdbcClient
                .sql(
                        """
                INSERT INTO published_document_snapshots
                  (document_id,title,slug,summary,content_markdown,visibility,knowledge_maturity,
                   published_revision_number,published_at,updated_at)
                SELECT id,title,slug,summary,content_markdown,visibility,knowledge_maturity,
                       current_revision_number,coalesce(published_at,now()),updated_at
                FROM documents WHERE slug=:slug AND visibility IN ('PUBLIC','UNLISTED')
                """)
                .param("slug", slug)
                .update();
    }

    private String publicNotFoundBody(String slug) throws Exception {
        return mockMvc.perform(
                        get("/api/public/documents/{slug}", slug)
                                .header("X-Correlation-ID", "same-public-404"))
                .andExpect(status().isNotFound())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.code").value("PUBLIC_DOCUMENT_NOT_FOUND"))
                .andReturn()
                .getResponse()
                .getContentAsString();
    }

    private static Stream<Arguments> visibilityMatrix() {
        return Stream.of(DocumentLifecycle.values())
                .flatMap(
                        lifecycle ->
                                Stream.of(DocumentVisibility.values())
                                        .map(
                                                visibility ->
                                                        Arguments.of(
                                                                lifecycle,
                                                                visibility,
                                                                lifecycle
                                                                                == DocumentLifecycle
                                                                                        .PUBLISHED
                                                                        && visibility
                                                                                == DocumentVisibility
                                                                                        .PUBLIC)));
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
