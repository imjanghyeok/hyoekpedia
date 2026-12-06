package com.imjanghyeog.knowledgeos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import java.util.List;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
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
class PublicTopicIntegrationTests {
    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mvc;
    @Autowired private JdbcClient jdbc;

    @BeforeEach
    void emptyOnlyTheIsolatedTestDatabase() {
        jdbc.sql("TRUNCATE documents CASCADE").update();
    }

    @Test
    void countsAndListsUseOnlyEligibleArticlesAndDeduplicateTags() throws Exception {
        UUID publicId = seed("eligible", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        publishedTags(publicId, "dns", "http", "java");
        seed("untagged", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        for (String[] state :
                List.of(
                        new String[] {"UNLISTED", "PUBLISHED", "KNOWLEDGE"},
                        new String[] {"PRIVATE", "PUBLISHED", "KNOWLEDGE"},
                        new String[] {"PUBLIC", "DRAFT", "KNOWLEDGE"},
                        new String[] {"PUBLIC", "ARCHIVED", "KNOWLEDGE"},
                        new String[] {"PUBLIC", "PUBLISHED", "NOTE"})) {
            publishedTags(seed("secret-" + UUID.randomUUID(), state[0], state[1], state[2]), "dns");
        }
        jdbc.sql(
                        "INSERT INTO tags(normalized_name,display_name) VALUES('postgresql','PostgreSQL') ON CONFLICT DO NOTHING")
                .update();
        jdbc.sql("INSERT INTO document_tags(document_id,normalized_name) VALUES(:id,'postgresql')")
                .param("id", publicId)
                .update();
        String counts =
                mvc.perform(get("/api/public/topics"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.totalDocuments").value(2))
                        .andExpect(jsonPath("$.items.length()").value(8))
                        .andExpect(
                                jsonPath("$.items[?(@.slug == 'web-network')].documentCount")
                                        .value(1))
                        .andExpect(
                                jsonPath("$.items[?(@.slug == 'languages')].documentCount")
                                        .value(1))
                        .andExpect(
                                jsonPath("$.items[?(@.slug == 'data-storage')].documentCount")
                                        .value(1))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(counts).doesNotContain("secret", "WORKING", publicId.toString(), "documentId");
        assertThat(
                        mvc.perform(get("/api/public/topics"))
                                .andReturn()
                                .getResponse()
                                .getHeader("Cache-Control"))
                .isEqualTo("no-store");
        mvc.perform(get("/api/public/topics/web-network/documents"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].title").value("Published eligible"));
        jdbc.sql("UPDATE documents SET visibility='PRIVATE' WHERE id=:id")
                .param("id", publicId)
                .update();
        mvc.perform(get("/api/public/topics"))
                .andExpect(jsonPath("$.totalDocuments").value(1))
                .andExpect(jsonPath("$.items[?(@.slug == 'web-network')].documentCount").value(0));
        mvc.perform(get("/api/public/topics/web-network/documents"))
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void globalSectionAndTopicSearchUsePublishedBodyInsteadOfSummary() throws Exception {
        UUID id = seed("body-search", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        publishedTags(id, "dns");
        jdbc.sql(
                        "UPDATE documents SET summary='summaryneedle', "
                                + "content_markdown='bodyneedle' WHERE id=:id")
                .param("id", id)
                .update();
        for (String endpoint :
                new String[] {
                    "/api/public/documents", "/api/public/topics/web-network/documents"
                }) {
            for (boolean section : new boolean[] {false, true}) {
                var body =
                        get(endpoint)
                                .param("q", "BODYNEEDLE")
                                .param("tag", "dns")
                                .param("size", "1");
                var summary = get(endpoint).param("q", "summaryneedle");
                if (section) {
                    body.param("section", "JOURNAL");
                    summary.param("section", "JOURNAL");
                }
                mvc.perform(body)
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.totalElements").value(1))
                        .andExpect(jsonPath("$.items[0].summary").value("summaryneedle"));
                mvc.perform(summary)
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.totalElements").value(0));
            }
        }
    }

    @Test
    void topicPaginationQueriesAndLegacyTagIntersectionRemainConsistent() throws Exception {
        for (int i = 0; i < 27; i++) {
            publishedTags(seed("topic-" + i, "PUBLIC", "PUBLISHED", "KNOWLEDGE"), "dns", "http");
        }
        mvc.perform(
                        get("/api/public/topics/web-network/documents")
                                .param("page", "1")
                                .param("size", "24"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(27))
                .andExpect(jsonPath("$.items.length()").value(3))
                .andExpect(jsonPath("$.totalPages").value(2));
        mvc.perform(
                        get("/api/public/topics/web-network/documents")
                                .param("q", "topic-26")
                                .param("tag", "dns"))
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/public/topics/web-network/documents").param("q", "%"))
                .andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/public/topics/web-network/documents").param("tag", "java"))
                .andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/public/topics/web-network/documents").param("page", "99"))
                .andExpect(jsonPath("$.items.length()").value(0));
    }

    @Test
    void invalidTopicsAndQueryBoundsFailWithStableErrors() throws Exception {
        for (String url :
                List.of(
                        "/api/public/topics/missing/documents",
                        "/api/public/topics/web-network/documents?page=-1",
                        "/api/public/topics/web-network/documents?size=101")) {
            mvc.perform(get(url))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("PUBLICATION_VALIDATION_FAILED"));
        }
        mvc.perform(get("/api/public/topics/web-network/documents").param("q", "x".repeat(201)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/public/topics/web-network/documents").param("q", "private\0query"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void openApiDocumentsTheCountAndTopicPageContracts() throws Exception {
        String contract =
                mvc.perform(get("/v3/api-docs"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.paths['/api/public/topics'].get").exists())
                        .andExpect(jsonPath("$.paths['/api/public/terms'].get").exists())
                        .andExpect(jsonPath("$.paths['/api/public/dictionary'].get").exists())
                        .andExpect(
                                jsonPath("$.paths['/api/public/terms/{tag}/documents'].get")
                                        .exists())
                        .andExpect(
                                jsonPath(
                                                "$.paths['/api/public/terms'].get.parameters[?(@.name == 'q')]")
                                        .isNotEmpty())
                        .andExpect(
                                jsonPath(
                                                "$.components.schemas.CreateDocumentRequest.properties.articleSection")
                                        .exists())
                        .andExpect(
                                jsonPath("$.paths['/api/public/topics/{slug}/documents'].get")
                                        .exists())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        Files.createDirectories(Path.of("build/generated"));
        Files.writeString(Path.of("build/generated/public-topics-openapi.json"), contract);
    }

    @Test
    void sectionsUseCurrentValuesAndTermAliasesNeverRevealHiddenTags() throws Exception {
        UUID visible = seed("journal-term", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        publishedTags(visible, "dns", "한글");
        UUID dictionary = seed("dictionary-term", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        publishedTags(dictionary, "dns");
        jdbc.sql("UPDATE documents SET article_section='DICTIONARY' WHERE id=:id")
                .param("id", dictionary)
                .update();
        for (String[] state :
                List.of(
                        new String[] {"UNLISTED", "PUBLISHED"},
                        new String[] {"PRIVATE", "PUBLISHED"},
                        new String[] {"PUBLIC", "DRAFT"},
                        new String[] {"PUBLIC", "ARCHIVED"})) {
            publishedTags(
                    seed("hidden-" + UUID.randomUUID(), state[0], state[1], "KNOWLEDGE"), "gc");
        }
        mvc.perform(get("/api/public/documents").param("section", "JOURNAL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].articleSection").value("JOURNAL"));
        mvc.perform(get("/api/public/documents").param("section", "DICTIONARY"))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].slug").value("dictionary-term"));
        mvc.perform(get("/api/public/topics").param("section", "DICTIONARY"))
                .andExpect(jsonPath("$.totalDocuments").value(1))
                .andExpect(jsonPath("$.items[?(@.slug == 'web-network')].documentCount").value(1));
        mvc.perform(
                        get("/api/public/topics/web-network/documents")
                                .param("section", "DICTIONARY")
                                .param("tag", "dns"))
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/public/terms").param("q", "domain name"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].tag").value("dns"))
                .andExpect(jsonPath("$.items[0].documentCount").value(2));
        mvc.perform(get("/api/public/terms").param("q", "Garbage"))
                .andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/public/terms").param("q", "WORKING SECRET"))
                .andExpect(jsonPath("$.totalElements").value(0));
        for (String query :
                List.of("x".repeat(121), "private\0value", "private\nvalue", "\nprivate")) {
            mvc.perform(get("/api/public/terms").param("q", query))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(get("/api/public/terms").param("q", "DNS").param("letter", "A"))
                .andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/public/terms").param("q", "%_"))
                .andExpect(jsonPath("$.totalElements").value(0));
        String terms =
                mvc.perform(get("/api/public/terms"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.totalElements").value(2))
                        .andExpect(jsonPath("$.items[?(@.tag == 'dns')].documentCount").value(2))
                        .andReturn()
                        .getResponse()
                        .getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(terms)
                .contains("Domain Name System")
                .doesNotContain("Garbage", "hidden", "PRIVATE", "documentId");
        mvc.perform(get("/api/public/terms").param("letter", "ㄷ"))
                .andExpect(jsonPath("$.items[0].tag").value("dns"));
        mvc.perform(get("/api/public/terms").param("letter", "ㄱ"))
                .andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/public/terms").param("letter", "ㅎ"))
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/public/terms").param("page", "2147483647"))
                .andExpect(jsonPath("$.items.length()").value(0));
        for (String url :
                List.of(
                        "/api/public/terms?letter=private",
                        "/api/public/terms?size=101",
                        "/api/public/terms?page=-1",
                        "/api/public/documents?section=PRIVATE")) {
            mvc.perform(get(url)).andExpect(status().isBadRequest());
        }
        jdbc.sql("UPDATE documents SET visibility='PRIVATE' WHERE id=:id")
                .param("id", visible)
                .update();
        mvc.perform(get("/api/public/terms"))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].documentCount").value(1));
    }

    @Test
    void dictionaryMatchesOnlyPublishedTitlesAndExplicitAliasesBeforePaging() throws Exception {
        UUID dns = dictionary("dns-definition", "DNS", "PUBLIC", "PUBLISHED");
        dictionary("dns-detail", "DNS 캐시", "PUBLIC", "PUBLISHED");
        dictionary("authn", "인증", "PUBLIC", "PUBLISHED");
        dictionary("authz", "인가", "PUBLIC", "PUBLISHED");
        publishedTags(dictionary("tls", "TLS", "PUBLIC", "PUBLISHED"), "dns");
        for (String[] state :
                List.of(
                        new String[] {"PRIVATE", "PUBLISHED"},
                        new String[] {"UNLISTED", "PUBLISHED"},
                        new String[] {"PUBLIC", "DRAFT"},
                        new String[] {"PUBLIC", "ARCHIVED"})) {
            dictionary("hidden-" + UUID.randomUUID(), "DNS hidden", state[0], state[1]);
        }
        seed("journal-only", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        mvc.perform(get("/api/public/dictionary").param("q", "dns").param("size", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.items[0].document.slug").value("dns-definition"))
                .andExpect(jsonPath("$.items[0].matchedBy").value("TITLE"));
        mvc.perform(
                        get("/api/public/dictionary")
                                .param("q", "dns")
                                .param("size", "1")
                                .param("page", "1"))
                .andExpect(jsonPath("$.items[0].document.slug").value("dns-detail"));
        for (String q : List.of("도메인", "domain name", " DOMAIN NAME SYSTEM ")) {
            mvc.perform(get("/api/public/dictionary").param("q", q))
                    .andExpect(jsonPath("$.totalElements").value(1))
                    .andExpect(jsonPath("$.items[0].document.slug").value("dns-definition"))
                    .andExpect(jsonPath("$.items[0].matchedBy").value("ALIAS"));
        }
        for (String q : List.of("인증", "인가")) {
            mvc.perform(get("/api/public/dictionary").param("q", q))
                    .andExpect(jsonPath("$.totalElements").value(1))
                    .andExpect(jsonPath("$.items[0].document.title").value(q));
        }
        for (String q :
                List.of(
                        "WORKING SECRET",
                        "PUBLIC BODY",
                        "not-found",
                        "%_",
                        "hidden",
                        "journal-only")) {
            mvc.perform(get("/api/public/dictionary").param("q", q))
                    .andExpect(jsonPath("$.totalElements").value(0));
        }
        mvc.perform(get("/api/public/dictionary")).andExpect(jsonPath("$.totalElements").value(5));
        mvc.perform(get("/api/public/dictionary").param("page", "2147483647"))
                .andExpect(jsonPath("$.items.length()").value(0));
        jdbc.sql("UPDATE documents SET visibility='PRIVATE' WHERE id=:id")
                .param("id", dns)
                .update();
        mvc.perform(get("/api/public/dictionary").param("q", "도메인"))
                .andExpect(jsonPath("$.totalElements").value(0));
        for (String q : List.of("x".repeat(121), "\nprivate", "a\0b")) {
            mvc.perform(get("/api/public/dictionary").param("q", q))
                    .andExpect(status().isBadRequest());
        }
        for (String url :
                List.of(
                        "/api/public/dictionary?page=-1",
                        "/api/public/dictionary?size=101",
                        "/api/public/terms/dns/documents?page=-1")) {
            mvc.perform(get(url))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("PUBLICATION_VALIDATION_FAILED"));
        }
    }

    @Test
    void indexKeepsBothSectionsAndRanksExactTitleAheadOfNewerTagMatch() throws Exception {
        UUID dns = dictionary("dns-exact", "DNS", "PUBLIC", "PUBLISHED");
        publishedTags(dns, "dns");
        jdbc.sql("UPDATE documents SET published_at='2020-01-01T00:00:00Z' WHERE id=:id")
                .param("id", dns)
                .update();
        publishedTags(dictionary("tls-related", "TLS", "PUBLIC", "PUBLISHED"), "dns");
        publishedTags(seed("journal-related", "PUBLIC", "PUBLISHED", "KNOWLEDGE"), "dns");
        publishedTags(dictionary("hidden-tag", "DNS hidden", "UNLISTED", "PUBLISHED"), "dns");
        mvc.perform(get("/api/public/terms/dns/documents").param("size", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.items[0].document.slug").value("dns-exact"))
                .andExpect(jsonPath("$.items[0].matchedBy").value("TITLE"))
                .andExpect(
                        jsonPath("$.items[0].document.publishedAt").value("2020-01-01T00:00:00Z"));
        mvc.perform(get("/api/public/terms/dns/documents").param("size", "1").param("page", "1"))
                .andExpect(jsonPath("$.items[0].document.articleSection").value("JOURNAL"))
                .andExpect(jsonPath("$.items[0].matchedBy").value("TAG"));
        mvc.perform(get("/api/public/terms/missing/documents"))
                .andExpect(jsonPath("$.totalElements").value(0));
        jdbc.sql("UPDATE documents SET lifecycle_status='DRAFT' WHERE id=:id")
                .param("id", dns)
                .update();
        mvc.perform(get("/api/public/terms/dns/documents"))
                .andExpect(jsonPath("$.totalElements").value(2));
    }

    private UUID dictionary(String slug, String title, String visibility, String lifecycle) {
        UUID id = seed(slug, visibility, lifecycle, "KNOWLEDGE");
        jdbc.sql("UPDATE documents SET title=:title,article_section='DICTIONARY' WHERE id=:id")
                .param("title", title)
                .param("id", id)
                .update();
        return id;
    }

    private void publishedTags(UUID id, String... tags) {
        for (String tag : tags) {
            jdbc.sql(
                            "INSERT INTO tags(normalized_name,display_name) VALUES(:tag,:tag) ON CONFLICT DO NOTHING")
                    .param("tag", tag)
                    .update();
            jdbc.sql("INSERT INTO document_tags(document_id,normalized_name) VALUES(:id,:tag)")
                    .param("id", id)
                    .param("tag", tag)
                    .update();
        }
    }

    private UUID seed(String slug, String visibility, String lifecycle, String type) {
        UUID id = UUID.randomUUID();
        boolean visible =
                visibility.equals("PUBLIC")
                        && lifecycle.equals("PUBLISHED")
                        && type.equals("KNOWLEDGE");
        jdbc.sql(
                        """
                INSERT INTO documents(id,owner_provider_id,document_type,title,slug,summary,content_markdown,
                  lifecycle_status,visibility,knowledge_maturity,current_revision_number,created_at,updated_at,published_at,archived_at)
                VALUES(:id,'123456',:type,:title,:slug,:summary,:body,:lifecycle,:visibility,
                  CASE WHEN :type='KNOWLEDGE' THEN 'SEED' ELSE NULL END,1,now(),now(),'2026-10-07T00:00:00Z',
                  CASE WHEN :lifecycle='ARCHIVED' THEN now() ELSE NULL END)
                """)
                .param("id", id)
                .param("type", type)
                .param("title", visible ? "Published " + slug : "WORKING SECRET")
                .param("summary", visible ? "Published summary" : "WORKING SECRET")
                .param("body", visible ? "PUBLIC BODY" : "PRIVATE BODY")
                .param("slug", slug.toLowerCase())
                .param("lifecycle", lifecycle)
                .param("visibility", visibility)
                .update();
        return id;
    }
}
