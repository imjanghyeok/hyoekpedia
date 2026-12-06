package com.imjanghyeog.knowledgeos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import java.util.Locale;
import java.nio.file.Files;
import java.nio.file.Path;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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
class PublicKnowledgeGraphIntegrationTests {
    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mvc;
    @Autowired private JdbcClient jdbc;
    private final ObjectMapper mapper = new ObjectMapper();

    @BeforeEach
    void emptyOnlyTheIsolatedTestDatabase() {
        jdbc.sql("TRUNCATE documents CASCADE").update();
    }

    @Test
    void anonymousProjectionChecksBothEndpointsAndUsesCurrentPublicMetadataAndRelations()
            throws Exception {
        UUID a = seed("alpha", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        UUID b = seed("beta", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        UUID c = seed("gamma", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        UUID hidden = seed("UNLISTED-SECRET", "UNLISTED", "PUBLISHED", "KNOWLEDGE");
        UUID privateId = seed("PRIVATE-SECRET", "PRIVATE", "PUBLISHED", "KNOWLEDGE");
        UUID withdrawn = seed("WITHDRAWN-SECRET", "PUBLIC", "REVIEW", "KNOWLEDGE");
        seed("NOTE-SECRET", "PUBLIC", "PUBLISHED", "NOTE");
        seed("ARCHIVED-SECRET", "PUBLIC", "ARCHIVED", "KNOWLEDGE");
        link("document_relations", a, b, 0);
        link("document_relations", a, hidden, 1);
        link("document_relations", privateId, b, 0);
        link("document_relations", withdrawn, a, 0);
        link("document_prerequisites", b, c, 0);
        String body =
                mvc.perform(get("/api/public/knowledge-graph"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.nodes.length()").value(3))
                        .andExpect(jsonPath("$.edges.length()").value(2))
                        .andExpect(jsonPath("$.totalElements").value(3))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(body.toLowerCase(Locale.ROOT))
                .doesNotContain(
                        "secret",
                        "working",
                        "document_id",
                        "contentmarkdown",
                        a.toString(),
                        b.toString());
        assertThat(body).contains("Published alpha", "PREREQUISITE", "RELATED");
        assertThat(
                        mvc.perform(get("/api/public/knowledge-graph"))
                                .andReturn()
                                .getResponse()
                                .getHeader("Cache-Control"))
                .isEqualTo("no-store");
        jdbc.sql("UPDATE documents SET visibility='PRIVATE' WHERE id=:id").param("id", b).update();
        mvc.perform(get("/api/public/knowledge-graph"))
                .andExpect(jsonPath("$.nodes.length()").value(2))
                .andExpect(jsonPath("$.edges.length()").value(0))
                .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void deterministicPagesAreBoundedAndTheContractIsDiscoverable() throws Exception {
        for (int i = 0; i < 205; i++) seed("node-" + i, "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        JsonNode first = response(0), second = response(1);
        assertThat(first.get("nodes").size()).isEqualTo(200);
        assertThat(second.get("nodes").size()).isEqualTo(5);
        assertThat(first.get("totalPages").asInt()).isEqualTo(2);
        assertThat(first).isEqualTo(response(0));
        for (JsonNode node : second.get("nodes"))
            assertThat(first.get("nodes").toString()).doesNotContain(node.get("slug").toString());
        mvc.perform(get("/api/public/knowledge-graph?page=-1")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/public/knowledge-graph?page=1000001"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/public/knowledge-graph?page=2"))
                .andExpect(jsonPath("$.nodes.length()").value(0));
        String contract =
                mvc.perform(get("/v3/api-docs"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.paths['/api/public/knowledge-graph'].get").exists())
                        .andExpect(
                                jsonPath(
                                                "$.components.schemas.PublicKnowledgeGraphNode.properties.documentId")
                                        .doesNotExist())
                        .andExpect(
                                jsonPath(
                                                "$.components.schemas.PublicKnowledgeGraphRelationKind.enum")
                                        .value(
                                                org.hamcrest.Matchers.containsInAnyOrder(
                                                        "RELATED", "PREREQUISITE")))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        Files.createDirectories(Path.of("build/generated"));
        Files.writeString(Path.of("build/generated/public-knowledge-openapi.json"), contract);
    }

    @Test
    void filtersUsePublishedSectionAndInclusiveUtcFirstPublicationDatesForNodesEdgesAndAreas()
            throws Exception {
        UUID first = seed("date-first", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        UUID last = seed("date-last", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        UUID outside = seed("date-outside", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        UUID dictionary = seed("date-dictionary", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        seed("PRIVATE-TIME-SECRET", "PRIVATE", "PUBLISHED", "KNOWLEDGE");
        seed("UNLISTED-TIME-SECRET", "UNLISTED", "PUBLISHED", "KNOWLEDGE");
        publication(first, "2026-01-02T00:00:00Z", "JOURNAL");
        publication(last, "2026-01-02T23:59:59.999999Z", "JOURNAL");
        publication(outside, "2026-01-03T00:00:00Z", "JOURNAL");
        publication(dictionary, "2026-01-02T12:00:00Z", "DICTIONARY");
        link("document_relations", first, last, 0);
        link("document_relations", first, outside, 1);
        String query = "?section=JOURNAL&from=2026-01-02&to=2026-01-02";
        var filtered = graph(query);
        assertThat(filtered.get("totalElements").asInt()).isEqualTo(2);
        assertThat(filtered.get("nodes").size()).isEqualTo(2);
        assertThat(filtered.get("edges").size()).isEqualTo(1);
        assertThat(filtered.get("areas").get(0).get("count").asInt()).isEqualTo(2);
        assertThat(filtered.get("areas").get(0).get("firstPublishedOn").asText())
                .isEqualTo("2026-01-02");
        assertThat(filtered.toString()).doesNotContain("SECRET", "date-outside", "date-dictionary");
        assertThat(
                        graph("?section=DICTIONARY&from=2026-01-02&to=2026-01-02")
                                .get("nodes")
                                .get(0)
                                .get("slug")
                                .asText())
                .isEqualTo("date-dictionary");
        assertThat(graph("?from=2026-01-03").get("nodes").toString()).contains("date-outside");
        assertThat(graph("?to=2026-01-01").get("areas")).isEmpty();
        assertThat(graph("?to=9999-12-31").get("totalElements").asInt()).isEqualTo(4);
    }

    @Test
    void filteredTwoHundredAndOneArticlesHaveAccurateBoundedAreaPreviews() throws Exception {
        for (int i = 0; i < 201; i++) {
            UUID id = seed("dictionary-" + i, "PUBLIC", "PUBLISHED", "KNOWLEDGE");
            publication(id, "2025-06-10T12:00:00Z", "DICTIONARY");
        }
        seed("other-kind", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        seed("PRIVATE-COUNT-SECRET", "PRIVATE", "PUBLISHED", "KNOWLEDGE");
        var first = graph("?section=DICTIONARY&from=2025-06-10&to=2025-06-10");
        var second = graph("?section=DICTIONARY&from=2025-06-10&to=2025-06-10&page=1");
        assertThat(first.get("totalElements").asInt()).isEqualTo(201);
        assertThat(first.get("nodes").size()).isEqualTo(200);
        assertThat(second.get("nodes").size()).isEqualTo(1);
        assertThat(first.get("areas").size()).isEqualTo(2);
        assertThat(first.get("areas").get(0).get("count").asInt()).isEqualTo(200);
        assertThat(first.get("areas").get(1).get("count").asInt()).isEqualTo(1);
        assertThat(first.get("areas").get(1).get("firstPublishedOn").asText())
                .isEqualTo("2025-06-10");
        assertThat(first.toString()).doesNotContain("other-kind", "SECRET");
        assertThat(first.get("nodes").toString())
                .doesNotContain(second.get("nodes").get(0).get("slug").toString());
    }

    @Test
    void areaMetadataHasAtMostSevenEntriesEvenOnAnOutOfRangePage() throws Exception {
        for (int i = 0; i < 1601; i++) seed("window-" + i, "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        var result = graph("?page=7");
        assertThat(result.get("areas").size()).isEqualTo(7);
        assertThat(result.get("areas").get(0).get("page").asInt()).isEqualTo(2);
        assertThat(result.get("areas").get(6).get("page").asInt()).isEqualTo(8);
        assertThat(result.get("areas").get(6).get("count").asInt()).isEqualTo(1);
        assertThat(graph("?page=1000000").get("areas")).isEqualTo(result.get("areas"));
        assertThat(graph("?page=1000000").get("nodes")).isEmpty();
    }

    @Test
    void malformedFiltersFailClosedWithoutEchoingValuesAndTheContractIncludesAreas()
            throws Exception {
        for (String query :
                java.util.List.of(
                        "?section=PRIVATE-MARKER",
                        "?from=2026-02-30",
                        "?from=0000-01-01",
                        "?to=PRIVATE-MARKER",
                        "?from=2026-04-01&to=2026-03-01",
                        "?section=JOURNAL&section=DICTIONARY")) {
            String body =
                    mvc.perform(get("/api/public/knowledge-graph" + query))
                            .andExpect(status().isBadRequest())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            assertThat(body)
                    .contains("PUBLICATION_VALIDATION_FAILED")
                    .doesNotContain("PRIVATE-MARKER");
        }
        mvc.perform(get("/v3/api-docs"))
                .andExpect(
                        jsonPath("$.components.schemas.PublicKnowledgeGraphArea.properties.count")
                                .exists())
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/public/knowledge-graph'].get.parameters[?(@.name == 'section')]")
                                .isNotEmpty());
    }

    @Test
    void galaxySectionFiltersPublishedTopologyWithoutLeakingHiddenSections() throws Exception {
        UUID a = seed("journal-a", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        UUID b = seed("journal-b", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        UUID word = seed("dictionary-word", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        UUID hidden = seed("private-secret", "PRIVATE", "PUBLISHED", "KNOWLEDGE");
        jdbc.sql("UPDATE documents SET article_section='DICTIONARY' WHERE id IN (:ids)")
                .param("ids", java.util.List.of(word, hidden))
                .update();
        link("document_relations", a, b, 0);
        link("document_relations", a, word, 1);
        link("document_prerequisites", word, b, 0);
        link("document_relations", hidden, a, 0);
        String body =
                mvc.perform(get("/api/public/knowledge-galaxies?section=JOURNAL"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.totalElements").value(2))
                        .andExpect(jsonPath("$.nodes.length()").value(2))
                        .andExpect(jsonPath("$.edges.length()").value(1))
                        .andExpect(jsonPath("$.galaxies[0].count").value(2))
                        .andExpect(jsonPath("$.crossings.length()").value(0))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(body)
                .contains("journal-a", "journal-b")
                .doesNotContain("dictionary-word", "private-secret");
        mvc.perform(get("/api/public/knowledge-galaxies?section=JOURNAL&overview=true"))
                .andExpect(jsonPath("$.nodes.length()").value(0))
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.galaxies[0].count").value(2));
        mvc.perform(get("/api/public/knowledge-galaxies?section=JOURNAL&galaxy=dictionary-word"))
                .andExpect(jsonPath("$.selectionMissing").value(true))
                .andExpect(jsonPath("$.nodes.length()").value(0));
        mvc.perform(get("/api/public/knowledge-galaxies?section=DICTIONARY"))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.nodes[0].slug").value("dictionary-word"))
                .andExpect(jsonPath("$.edges.length()").value(0));
        for (String query : java.util.List.of("", "?section=ALL")) {
            mvc.perform(get("/api/public/knowledge-galaxies" + query))
                    .andExpect(jsonPath("$.totalElements").value(3))
                    .andExpect(jsonPath("$.edges.length()").value(3));
        }
        mvc.perform(get("/api/public/knowledge-galaxies?section=PRIVATE-MARKER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PUBLICATION_VALIDATION_FAILED"));
        jdbc.sql("UPDATE documents SET visibility='PRIVATE' WHERE id=:id").param("id", b).update();
        mvc.perform(get("/api/public/knowledge-galaxies?section=JOURNAL"))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.edges.length()").value(0));
        String contract =
                mvc.perform(get("/v3/api-docs")).andReturn().getResponse().getContentAsString();
        assertThat(
                        mapper.readTree(contract)
                                .at("/paths/~1api~1public~1knowledge-galaxies/get/parameters")
                                .toString())
                .contains("section");
    }

    @Test
    void galaxyProjectionIncludes201StarsInOneGalaxyAndChecksAllPublicTopologyEndpoints()
            throws Exception {
        UUID alpha = seed("alpha", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        UUID beta = seed("beta", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        for (int i = 0; i < 199; i++) seed("star-" + i, "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        UUID hidden = seed("private-secret", "PRIVATE", "PUBLISHED", "KNOWLEDGE");
        UUID unlisted = seed("unlisted-secret", "UNLISTED", "PUBLISHED", "KNOWLEDGE");
        UUID withdrawn = seed("withdrawn-secret", "PUBLIC", "REVIEW", "KNOWLEDGE");
        seed("archived-secret", "PUBLIC", "ARCHIVED", "KNOWLEDGE");
        seed("note-secret", "PUBLIC", "PUBLISHED", "NOTE");
        link("document_relations", alpha, beta, 0);
        link("document_relations", alpha, hidden, 1);
        link("document_relations", unlisted, alpha, 0);
        link("document_prerequisites", withdrawn, beta, 0);
        String body =
                mvc.perform(get("/api/public/knowledge-galaxies"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.nodes.length()").value(201))
                        .andExpect(jsonPath("$.galaxies.length()").value(1))
                        .andExpect(jsonPath("$.galaxies[0].count").value(201))
                        .andExpect(jsonPath("$.edges.length()").value(1))
                        .andExpect(jsonPath("$.totalElements").value(201))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(body)
                .doesNotContain(
                        "secret", "WORKING", "PRIVATE BODY", alpha.toString(), beta.toString());
        assertThat(
                        mvc.perform(get("/api/public/knowledge-galaxies"))
                                .andReturn()
                                .getResponse()
                                .getHeader("Cache-Control"))
                .isEqualTo("no-store");
        mvc.perform(get("/api/public/knowledge-galaxies?overview=true"))
                .andExpect(jsonPath("$.nodes.length()").value(0))
                .andExpect(jsonPath("$.galaxies[0].count").value(201));
        jdbc.sql("UPDATE documents SET visibility='PRIVATE' WHERE id=:id")
                .param("id", alpha)
                .update();
        mvc.perform(get("/api/public/knowledge-galaxies?galaxy=alpha"))
                .andExpect(jsonPath("$.selectionMissing").value(true))
                .andExpect(jsonPath("$.nodes.length()").value(0))
                .andExpect(jsonPath("$.galaxies[0].root").value("beta"))
                .andExpect(jsonPath("$.totalElements").value(200));
    }

    @Test
    void largeGalaxyProjectionSplitsWithoutDroppingArticlesAndExposesOnlySelectedMetadata()
            throws Exception {
        for (int i = 0; i < 251; i++) seed("node-" + i, "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        var overview =
                mapper.readTree(
                        mvc.perform(get("/api/public/knowledge-galaxies"))
                                .andExpect(status().isOk())
                                .andReturn()
                                .getResponse()
                                .getContentAsString());
        assertThat(overview.get("nodes").size()).isZero();
        assertThat(overview.get("galaxies").size()).isEqualTo(2);
        int total = 0;
        for (var galaxy : overview.get("galaxies")) {
            var selected =
                    mapper.readTree(
                            mvc.perform(
                                            get("/api/public/knowledge-galaxies")
                                                    .param("galaxy", galaxy.get("root").asText()))
                                    .andExpect(status().isOk())
                                    .andReturn()
                                    .getResponse()
                                    .getContentAsString());
            assertThat(selected.get("nodes").size()).isBetween(1, 250);
            total += selected.get("nodes").size();
        }
        assertThat(total).isEqualTo(251);
        mvc.perform(get("/api/public/knowledge-galaxies?galaxy=PRIVATE-MARKER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PUBLICATION_VALIDATION_FAILED"));
        mvc.perform(get("/v3/api-docs"))
                .andExpect(jsonPath("$.paths['/api/public/knowledge-galaxies']").exists());
    }

    @Test
    void crossGalaxyMovesAreDerivedFromRealEdgesAndDisappearWhenTheHubIsHidden() throws Exception {
        UUID hub = seed("hub", "PUBLIC", "PUBLISHED", "KNOWLEDGE");
        for (int i = 0; i < 250; i++) {
            UUID leaf = seed("leaf-" + i, "PUBLIC", "PUBLISHED", "KNOWLEDGE");
            link("document_relations", leaf, hub, 0);
        }
        var sky =
                mapper.readTree(
                        mvc.perform(get("/api/public/knowledge-galaxies?overview=true"))
                                .andExpect(status().isOk())
                                .andReturn()
                                .getResponse()
                                .getContentAsString());
        assertThat(sky.get("galaxies").size()).isEqualTo(2);
        assertThat(sky.get("routes").size()).isEqualTo(1);
        for (var region : sky.get("galaxies")) {
            var chosen =
                    mapper.readTree(
                            mvc.perform(
                                            get("/api/public/knowledge-galaxies")
                                                    .param("galaxy", region.get("root").asText()))
                                    .andExpect(status().isOk())
                                    .andReturn()
                                    .getResponse()
                                    .getContentAsString());
            assertThat(chosen.get("crossings").size()).isEqualTo(1);
            assertThat(chosen.get("crossings").get(0).get("galaxy").asText())
                    .isNotEqualTo(chosen.get("selectedGalaxy").asText());
            assertThat(chosen.get("nodes").size()).isBetween(1, 250);
        }
        jdbc.sql("UPDATE documents SET visibility='PRIVATE' WHERE id=:id")
                .param("id", hub)
                .update();
        mvc.perform(get("/api/public/knowledge-galaxies"))
                .andExpect(jsonPath("$.nodes.length()").value(250))
                .andExpect(jsonPath("$.edges.length()").value(0))
                .andExpect(jsonPath("$.routes.length()").value(0))
                .andExpect(jsonPath("$.crossings.length()").value(0))
                .andExpect(jsonPath("$.galaxies.length()").value(1));
    }

    private JsonNode graph(String query) throws Exception {
        return mapper.readTree(
                mvc.perform(get("/api/public/knowledge-graph" + query))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString());
    }

    private void publication(UUID id, String time, String section) {
        jdbc.sql(
                        "UPDATE documents SET published_at=CAST(:time AS timestamptz),article_section=:section WHERE id=:id")
                .param("id", id)
                .param("time", time)
                .param("section", section)
                .update();
    }

    private JsonNode response(int page) throws Exception {
        return mapper.readTree(
                mvc.perform(get("/api/public/knowledge-graph?page=" + page))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString());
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

    private void link(String table, UUID source, UUID target, int position) {
        jdbc.sql(
                        "INSERT INTO "
                                + table
                                + "(source_document_id,target_document_id,position) VALUES(:source,:target,:position)")
                .param("source", source)
                .param("target", target)
                .param("position", position)
                .update();
    }
}
