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
import java.util.UUID;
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
class VisualPublicationIntegrationTests {
    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mvc;
    @Autowired private JdbcClient jdbc;
    private final ObjectMapper mapper = new ObjectMapper();

    private OAuth2LoginRequestPostProcessor owner() {
        return actor("123456");
    }

    private OAuth2LoginRequestPostProcessor actor(String id) {
        return oauth2Login()
                .oauth2User(
                        new DefaultOAuth2User(
                                Set.of(new SimpleGrantedAuthority(OWNER_AUTHORITY)),
                                Map.of("id", id),
                                "id"));
    }

    private String send(
            org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request,
            Object body,
            int status)
            throws Exception {
        return mvc.perform(
                        request.with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(mapper.writeValueAsString(body)))
                .andExpect(status().is(status))
                .andReturn()
                .getResponse()
                .getContentAsString();
    }

    private Map<String, Object> scene(String text) {
        var element =
                new java.util.HashMap<String, Object>(
                        Map.of(
                                "id",
                                "SECRET_ELEMENT",
                                "type",
                                "TEXT",
                                "content",
                                text,
                                "x",
                                10,
                                "y",
                                10,
                                "width",
                                900,
                                "height",
                                900,
                                "layer",
                                0,
                                "locked",
                                false));
        element.put("hidden", false);
        return Map.of(
                "id",
                "SECRET_SCENE",
                "width",
                1080,
                "height",
                1920,
                "durationMillis",
                1000,
                "elements",
                List.of(element),
                "connections",
                List.of(),
                "animations",
                List.of());
    }

    private String project(String text) throws Exception {
        return mapper.readTree(
                        send(
                                post("/api/workspace/visual-projects"),
                                Map.of("schemaVersion", 1, "scenes", List.of(scene(text))),
                                201))
                .get("id")
                .asText();
    }

    private Map<String, Object> reviewRequest(
            String slug, String visibility, int revision, String title) {
        return Map.of(
                "expectedProjectRevisionNumber",
                revision,
                "revisionNumber",
                revision,
                "title",
                title,
                "summary",
                "Readable summary",
                "slug",
                slug,
                "visibility",
                visibility,
                "scenes",
                List.of(
                        Map.of(
                                "sceneIndex",
                                0,
                                "caption",
                                "Step one",
                                "transcript",
                                "Browser sends request to server.")));
    }

    @Test
    void savingANewVisualOutputPreservesThePublishedArticleUntilItsSelectionChanges()
            throws Exception {
        String projectId = project("Original visual output");
        String original = latestOutput();
        String originalSlug = "visual-" + original;
        String originalImage =
                "/api/public/visuals/"
                        + originalSlug
                        + "/snapshots/"
                        + original
                        + "/scenes/0/export.svg";
        mvc.perform(get(originalImage)).andExpect(status().isNotFound());

        String title = "Article with a saved visual";
        String article =
                mapper.readTree(
                                send(
                                        post("/api/workspace/documents"),
                                        Map.of(
                                                "title",
                                                title,
                                                "contentMarkdown",
                                                "Body",
                                                "links",
                                                Map.of("visualIds", List.of(original))),
                                        201))
                        .get("id")
                        .asText();
        mvc.perform(get(originalImage)).andExpect(status().isNotFound());

        String articleSlug = "saved-visual-" + UUID.randomUUID();
        String articleVisuals = "/api/public/documents/" + articleSlug + "/visuals";
        send(
                post("/api/workspace/documents/{id}/publish", article),
                Map.of("expectedRevisionNumber", 1, "slug", articleSlug, "visibility", "PUBLIC"),
                200);
        assertThat(read(articleVisuals)).contains(originalImage);
        String svg = read(originalImage);
        assertThat(svg).contains("Original visual output");

        send(
                put("/api/workspace/visual-projects/{id}", projectId),
                Map.of(
                        "expectedRevisionNumber", 1,
                        "schemaVersion", 1,
                        "scenes", List.of(scene("Replacement visual output"))),
                200);
        String replacement = latestOutput();
        assertThat(replacement).isNotEqualTo(original);
        String replacementImage =
                "/api/public/visuals/visual-"
                        + replacement
                        + "/snapshots/"
                        + replacement
                        + "/scenes/0/export.svg";
        mvc.perform(get(replacementImage)).andExpect(status().isNotFound());
        assertThat(read(articleVisuals)).contains(originalImage).doesNotContain(replacementImage);
        assertThat(read(originalImage)).isEqualTo(svg);

        send(
                put("/api/workspace/documents/{id}", article),
                Map.of(
                        "expectedRevisionNumber",
                        2,
                        "title",
                        title,
                        "contentMarkdown",
                        "Body with replacement visual",
                        "lifecycle",
                        "PUBLISHED",
                        "links",
                        Map.of("visualIds", List.of(replacement))),
                200);
        assertThat(read(articleVisuals)).contains(replacementImage).doesNotContain(originalImage);
        assertThat(read(replacementImage)).contains("Replacement visual output");
        mvc.perform(get(originalImage)).andExpect(status().isNotFound());
    }

    private String latestOutput() throws Exception {
        String response =
                mvc.perform(get("/api/workspace/visual-publications/candidates").with(owner()))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return mapper.readTree(response).at("/items/0/snapshotId").asText();
    }

    @Test
    void reviewedSimulationsPermitOnlyPureBoundedReaderInputAndRevokeWithTheirSnapshots()
            throws Exception {
        reviewedSimulations(
                java.util.Arrays.stream(
                                com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation.Kind
                                        .values())
                        .filter(kind -> kind.ordinal() < 8)
                        .toArray(
                                com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation.Kind[]
                                        ::new),
                "synthetic-simulation-api");
    }

    @Test
    void reviewedSystemModelsHaveTheSameOwnerCsrfHiddenImmutableAndRevocationBoundaries()
            throws Exception {
        reviewedSimulations(
                new com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation.Kind[] {
                    com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation.Kind.LOAD_BALANCER,
                    com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation.Kind.KAFKA,
                    com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation.Kind.EVENT_LOOP
                },
                "synthetic-systems-api");
    }

    private void reviewedSimulations(
            com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation.Kind[] kinds, String slug)
            throws Exception {
        var scenes = new java.util.ArrayList<Map<String, Object>>();
        long before =
                jdbc.sql("SELECT count(*) FROM visual_explanation_projects")
                        .query(Long.class)
                        .single();
        for (var kind : kinds) {
            var definition =
                    com.imjanghyeog.knowledgeos.visual.application.SimulationFixtures.simulation(
                            kind);
            String json = mapper.writeValueAsString(definition);
            mvc.perform(
                            post("/api/workspace/visual-simulation-preview")
                                    .contentType("application/json")
                                    .content(json))
                    .andExpect(status().isUnauthorized());
            mvc.perform(
                            post("/api/workspace/visual-simulation-preview")
                                    .with(owner())
                                    .contentType("application/json")
                                    .content(json))
                    .andExpect(status().isForbidden());
            String result = send(post("/api/workspace/visual-simulation-preview"), definition, 200);
            assertThat(mapper.readTree(result).at("/simulation/trace/kind").asText())
                    .isEqualTo(kind.name());
            assertThat(result).doesNotContain(definition.id(), "\"locked\"", "\"hidden\"");
            var hidden =
                    new com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation(
                            "PRIVATE_HIDDEN_" + kind,
                            kind,
                            40,
                            1000,
                            1000,
                            640,
                            "SECRET_SIMULATION",
                            "SECRET_CONDITIONS",
                            true,
                            true,
                            definition.input());
            scenes.add(
                    Map.of(
                            "id",
                            "PRIVATE_SCENE_" + kind,
                            "width",
                            1080,
                            "height",
                            1920,
                            "durationMillis",
                            4000,
                            "elements",
                            List.of(),
                            "connections",
                            List.of(),
                            "animations",
                            List.of(),
                            "simulations",
                            List.of(definition, hidden)));
        }
        assertThat(
                        jdbc.sql("SELECT count(*) FROM visual_explanation_projects")
                                .query(Long.class)
                                .single())
                .isEqualTo(before);
        String id =
                mapper.readTree(
                                send(
                                        post("/api/workspace/visual-projects"),
                                        Map.of("schemaVersion", 1, "scenes", scenes),
                                        201))
                        .get("id")
                        .asText();
        var selected = new java.util.ArrayList<Map<String, Object>>();
        for (int i = 0; i < kinds.length; i++) {
            selected.add(
                    Map.of(
                            "sceneIndex",
                            i,
                            "caption",
                            kinds[i].name(),
                            "transcript",
                            "Approved synthetic calculation"));
        }
        String base = "/api/workspace/visual-projects/" + id + "/publication";
        String unpublishedPath =
                "/api/public/visuals/"
                        + slug
                        + "/snapshots/"
                        + UUID.randomUUID()
                        + "/scenes/0/simulations/0/run";
        mvc.perform(
                        post(unpublishedPath)
                                .contentType("application/json")
                                .content(
                                        mapper.writeValueAsString(
                                                com.imjanghyeog.knowledgeos.visual.application
                                                        .SimulationFixtures.simulation(kinds[0])
                                                        .input())))
                .andExpect(status().isNotFound());
        String review =
                mapper.readTree(
                                send(
                                        post(base + "/review"),
                                        Map.of(
                                                "expectedProjectRevisionNumber",
                                                1,
                                                "revisionNumber",
                                                1,
                                                "title",
                                                "Synthetic simulations",
                                                "summary",
                                                "Readable teaching models",
                                                "slug",
                                                slug,
                                                "visibility",
                                                "PUBLIC",
                                                "scenes",
                                                selected),
                                        200))
                        .get("reviewId")
                        .asText();
        String snapshot =
                mapper.readTree(
                                send(
                                        post(base + "/publish"),
                                        Map.of(
                                                "reviewId",
                                                review,
                                                "expectedPublicationRevisionNumber",
                                                0),
                                        200))
                        .at("/currentSnapshot/snapshotId")
                        .asText();
        var published =
                mvc.perform(get("/api/public/visuals/" + slug))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(published).doesNotContain("PRIVATE_", "SECRET_", "\"locked\"", "\"hidden\"", id);
        var dto = mapper.readTree(published);
        for (int i = 0; i < kinds.length; i++) {
            assertThat(dto.at("/scenes/" + i + "/simulations").size()).isEqualTo(1);
            String path =
                    "/api/public/visuals/"
                            + slug
                            + "/snapshots/"
                            + snapshot
                            + "/scenes/"
                            + i
                            + "/simulations/0/run";
            var input =
                    com.imjanghyeog.knowledgeos.visual.application.SimulationFixtures.simulation(
                                    kinds[i])
                            .input();
            var recalculated =
                    mvc.perform(
                                    post(path)
                                            .contentType("application/json")
                                            .content(mapper.writeValueAsString(input)))
                            .andExpect(status().isOk())
                            .andExpect(header().string("Cache-Control", "no-store"))
                            .andExpect(header().doesNotExist("Set-Cookie"))
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            assertThat(mapper.readTree(recalculated))
                    .isEqualTo(dto.at("/scenes/" + i + "/simulations/0/trace"));
            String hiddenPath = path.replace("/simulations/0/", "/simulations/1/");
            mvc.perform(
                            post(hiddenPath)
                                    .contentType("application/json")
                                    .content(mapper.writeValueAsString(input)))
                    .andExpect(status().isNotFound());
            var unexpected =
                    mapper.convertValue(
                            input,
                            new com.fasterxml.jackson.core.type.TypeReference<
                                    java.util.HashMap<String, Object>>() {});
            unexpected.put("kind", "LRU");
            unexpected.put("script", "PRIVATE");
            mvc.perform(
                            post(path)
                                    .contentType("application/json")
                                    .content(mapper.writeValueAsString(unexpected)))
                    .andExpect(status().isBadRequest());
        }
        assertThat(
                        jdbc.sql(
                                        "SELECT current_revision_number FROM visual_explanation_projects WHERE id=:id")
                                .param("id", UUID.fromString(id))
                                .query(Integer.class)
                                .single())
                .isEqualTo(1);
        String path =
                "/api/public/visuals/"
                        + slug
                        + "/snapshots/"
                        + snapshot
                        + "/scenes/0/simulations/0/run";
        boolean system =
                kinds[0]
                        == com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation.Kind
                                .LOAD_BALANCER;
        var changedInput =
                system
                        ? new com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation.Input(
                                List.of(),
                                null,
                                null,
                                null,
                                null,
                                List.of(),
                                null,
                                List.of(),
                                new com.imjanghyeog.knowledgeos.visual.domain.SimulationWorkload(
                                        com.imjanghyeog.knowledgeos.visual.domain.SimulationWorkload
                                                .Policy.RR,
                                        1.0,
                                        List.of(),
                                        List.of(
                                                new com.imjanghyeog.knowledgeos.visual.domain
                                                        .SimulationWorkload.Request(0.0, 1.0))),
                                null,
                                null)
                        : new com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation.Input(
                                List.of(9.0, 1.0, 1.0, -2.0),
                                null,
                                null,
                                null,
                                null,
                                List.of(),
                                null);
        mvc.perform(
                        post(path)
                                .contentType("application/json")
                                .content(mapper.writeValueAsString(changedInput)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.outcome.values[0]").value(system ? 1.0 : -2.0));
        assertThat(
                        mapper.readTree(read("/api/public/visuals/" + slug))
                                .at("/scenes/0/simulations/0/trace"))
                .isEqualTo(dto.at("/scenes/0/simulations/0/trace"));
        var changedSource = new java.util.ArrayList<>(scenes);
        var firstScene = new java.util.HashMap<>(scenes.getFirst());
        firstScene.put("simulations", List.of());
        changedSource.set(0, firstScene);
        send(
                put("/api/workspace/visual-projects/{id}", id),
                Map.of("expectedRevisionNumber", 1, "schemaVersion", 1, "scenes", changedSource),
                200);
        mvc.perform(
                        post(path)
                                .contentType("application/json")
                                .content(mapper.writeValueAsString(changedInput)))
                .andExpect(status().isOk());
        mvc.perform(
                        post(path.replace(snapshot, UUID.randomUUID().toString()))
                                .contentType("application/json")
                                .content(mapper.writeValueAsString(changedInput)))
                .andExpect(status().isNotFound());
        mvc.perform(post(path).contentType("application/json").content(" ".repeat(65537)))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.code").value("SIMULATION_INPUT_TOO_LARGE"));
        mvc.perform(
                        post("/api/public/visuals/" + slug)
                                .contentType("application/json")
                                .content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(
                        post(base + "/unpublish")
                                .with(owner())
                                .contentType("application/json")
                                .content("{\"expectedPublicationRevisionNumber\":1}"))
                .andExpect(status().isForbidden());
        send(post(base + "/unpublish"), Map.of("expectedPublicationRevisionNumber", 1), 200);
        for (int i = 0; i < kinds.length; i++) {
            String revoked = path.replace("/scenes/0/", "/scenes/" + i + "/");
            var input =
                    com.imjanghyeog.knowledgeos.visual.application.SimulationFixtures.simulation(
                                    kinds[i])
                            .input();
            mvc.perform(
                            post(revoked)
                                    .contentType("application/json")
                                    .content(mapper.writeValueAsString(input)))
                    .andExpect(status().isNotFound());
            mvc.perform(get(dto.at("/scenes/" + i + "/imageUrl").asText()))
                    .andExpect(status().isNotFound());
        }
    }

    @Test
    void
            advancedEffectsPreviewReviewPublicProjectionAndRevocationExcludeEveryHiddenAndPrivateField()
                    throws Exception {
        var scenes = new java.util.ArrayList<Map<String, Object>>();
        var kinds = com.imjanghyeog.knowledgeos.visual.domain.VisualEffect.Kind.values();
        for (var kind : kinds) {
            var effect = com.imjanghyeog.knowledgeos.visual.application.EffectFixtures.effect(kind);
            var previewBody = Map.of("effect", effect, "timeMillis", 4000);
            var request =
                    post("/api/workspace/visual-effect-preview")
                            .contentType("application/json")
                            .content(mapper.writeValueAsString(previewBody));
            mvc.perform(request).andExpect(status().isUnauthorized());
            mvc.perform(
                            post("/api/workspace/visual-effect-preview")
                                    .with(owner())
                                    .contentType("application/json")
                                    .content(mapper.writeValueAsString(previewBody)))
                    .andExpect(status().isForbidden());
            String preview = send(post("/api/workspace/visual-effect-preview"), previewBody, 200);
            assertThat(preview).doesNotContain(effect.id(), "\"locked\"", "\"hidden\"");
            assertThat(mapper.readTree(preview).at("/effect/kind").asText()).isEqualTo(kind.name());
            var hidden =
                    new com.imjanghyeog.knowledgeos.visual.domain.VisualEffect(
                            "PRIVATE_HIDDEN_" + kind,
                            kind,
                            40,
                            1000,
                            1000,
                            640,
                            "SECRET_EFFECT",
                            true,
                            true,
                            effect.interpolation(),
                            effect.parallax(),
                            effect.keyframes(),
                            effect.path(),
                            effect.morph(),
                            effect.particles(),
                            effect.typography(),
                            effect.lines(),
                            effect.compare(),
                            effect.space(),
                            effect.playground());
            scenes.add(
                    Map.of(
                            "id",
                            "PRIVATE_EFFECT_SCENE_" + kind,
                            "width",
                            1080,
                            "height",
                            1920,
                            "durationMillis",
                            8000,
                            "elements",
                            List.of(),
                            "connections",
                            List.of(),
                            "animations",
                            List.of(),
                            "effects",
                            List.of(effect, hidden),
                            "playbackDrive",
                            "SCROLL"));
            var invalid = mapper.valueToTree(effect);
            ((com.fasterxml.jackson.databind.node.ObjectNode) invalid)
                    .put("script", "PRIVATE_PAYLOAD");
            send(
                    post("/api/workspace/visual-effect-preview"),
                    Map.of("effect", invalid, "timeMillis", 4000),
                    400);
        }
        String id =
                mapper.readTree(
                                send(
                                        post("/api/workspace/visual-projects"),
                                        Map.of("schemaVersion", 1, "scenes", scenes),
                                        201))
                        .get("id")
                        .asText();
        var selected = new java.util.ArrayList<Map<String, Object>>();
        for (int i = 0; i < kinds.length; i++) {
            selected.add(
                    Map.of(
                            "sceneIndex",
                            i,
                            "caption",
                            kinds[i].name(),
                            "transcript",
                            "Approved numeric effect"));
        }
        String base = "/api/workspace/visual-projects/" + id + "/publication";
        String reviewId =
                mapper.readTree(
                                send(
                                        post(base + "/review"),
                                        Map.of(
                                                "expectedProjectRevisionNumber",
                                                1,
                                                "revisionNumber",
                                                1,
                                                "title",
                                                "Synthetic advanced effects",
                                                "summary",
                                                "Readable frames",
                                                "slug",
                                                "synthetic-effects-api",
                                                "visibility",
                                                "PUBLIC",
                                                "scenes",
                                                selected),
                                        200))
                        .get("reviewId")
                        .asText();
        String snapshot =
                mapper.readTree(
                                send(
                                        post(base + "/publish"),
                                        Map.of(
                                                "reviewId",
                                                reviewId,
                                                "expectedPublicationRevisionNumber",
                                                0),
                                        200))
                        .at("/currentSnapshot/snapshotId")
                        .asText();
        var published = mapper.readTree(read("/api/public/visuals/synthetic-effects-api"));
        assertThat(published.toString())
                .doesNotContain("PRIVATE_", "SECRET_", "\"locked\"", "\"hidden\"", id);
        for (int i = 0; i < kinds.length; i++) {
            assertThat(published.at("/scenes/" + i + "/motion/effects").size()).isEqualTo(1);
            assertThat(published.at("/scenes/" + i + "/motion/playbackDrive").asText())
                    .isEqualTo("SCROLL");
            mvc.perform(get(published.at("/scenes/" + i + "/imageUrl").asText()))
                    .andExpect(status().isOk());
        }
        var first = new java.util.HashMap<>(scenes.getFirst());
        first.put("effects", List.of());
        var edited = new java.util.ArrayList<>(scenes);
        edited.set(0, first);
        send(
                put("/api/workspace/visual-projects/{id}", id),
                Map.of("expectedRevisionNumber", 1, "schemaVersion", 1, "scenes", edited),
                200);
        assertThat(mapper.readTree(read("/api/public/visuals/synthetic-effects-api")))
                .isEqualTo(published);
        mvc.perform(
                        post("/api/public/visuals/synthetic-effects-api/snapshots/"
                                        + snapshot
                                        + "/scenes/0/effects/0/run")
                                .contentType("application/json")
                                .content("{}"))
                .andExpect(status().isUnauthorized());
        send(post(base + "/unpublish"), Map.of("expectedPublicationRevisionNumber", 1), 200);
        mvc.perform(get("/api/public/visuals/synthetic-effects-api"))
                .andExpect(status().isNotFound());
        for (int i = 0; i < kinds.length; i++) {
            mvc.perform(get(published.at("/scenes/" + i + "/imageUrl").asText()))
                    .andExpect(status().isNotFound());
        }
    }

    @Test
    void allDataChartsUseOwnerOnlyPreviewAndImmutableReviewedProjection() throws Exception {
        var types = com.imjanghyeog.knowledgeos.visual.domain.VisualChart.Kind.values();
        var source = new java.util.ArrayList<Map<String, Object>>();
        long before =
                jdbc.sql("SELECT count(*) FROM visual_explanation_projects")
                        .query(Long.class)
                        .single();
        for (var type : types) {
            var input =
                    com.imjanghyeog.knowledgeos.visual.application.VisualChartFixtures.chart(
                            type,
                            com.imjanghyeog.knowledgeos.visual.application.VisualChartFixtures.rows(
                                    type));
            mvc.perform(
                            post("/api/workspace/visual-chart-preview")
                                    .with(csrf())
                                    .contentType("application/json")
                                    .content(mapper.writeValueAsString(input)))
                    .andExpect(status().isUnauthorized());
            mvc.perform(
                            post("/api/workspace/visual-chart-preview")
                                    .with(owner())
                                    .contentType("application/json")
                                    .content(mapper.writeValueAsString(input)))
                    .andExpect(status().isForbidden());
            String preview = send(post("/api/workspace/visual-chart-preview"), input, 200);
            assertThat(mapper.readTree(preview).at("/plot/kind").asText()).isEqualTo(type.name());
            assertThat(preview).doesNotContain(input.id(), "locked", "hidden");
            var safeInput =
                    mapper.convertValue(
                            input,
                            new com.fasterxml.jackson.core.type.TypeReference<
                                    java.util.HashMap<String, Object>>() {});
            safeInput.put("id", "PRIVATE_CHART_" + type.name());
            var hidden = new java.util.HashMap<>(safeInput);
            hidden.put("id", "PRIVATE_HIDDEN_" + type.name());
            hidden.put("hidden", true);
            hidden.put("title", "SECRET_CHART");
            hidden.put("conditions", "SECRET_CONDITIONS");
            source.add(
                    Map.of(
                            "id",
                            "PRIVATE_SCENE_" + type.name(),
                            "width",
                            1080,
                            "height",
                            1920,
                            "durationMillis",
                            4000,
                            "elements",
                            List.of(),
                            "connections",
                            List.of(),
                            "animations",
                            List.of(),
                            "charts",
                            List.of(safeInput, hidden)));
        }
        assertThat(
                        jdbc.sql("SELECT count(*) FROM visual_explanation_projects")
                                .query(Long.class)
                                .single())
                .isEqualTo(before);
        String id =
                mapper.readTree(
                                send(
                                        post("/api/workspace/visual-projects"),
                                        Map.of("schemaVersion", 1, "scenes", source),
                                        201))
                        .get("id")
                        .asText();
        mvc.perform(get("/api/workspace/visual-projects/{id}", id).with(owner()))
                .andExpect(jsonPath("$.scenes[0].charts[1].hidden").value(true));
        String slug = "charts-" + UUID.randomUUID();
        var images = new java.util.ArrayList<String>();
        for (int batch = 0; batch < 2; batch++) {
            var selected = new java.util.ArrayList<Map<String, Object>>();
            for (int index = batch * 8; index < batch * 8 + 8; index++) {
                selected.add(
                        Map.of(
                                "sceneIndex",
                                index,
                                "caption",
                                types[index].name(),
                                "transcript",
                                "Approved numeric chart"));
            }
            var reviewInput =
                    new java.util.HashMap<>(reviewRequest(slug, "PUBLIC", 1, "Synthetic charts"));
            reviewInput.put("scenes", selected);
            String review =
                    mapper.readTree(
                                    send(
                                            post(
                                                    "/api/workspace/visual-projects/{id}/publication/review",
                                                    id),
                                            reviewInput,
                                            200))
                            .get("reviewId")
                            .asText();
            publish(id, review, batch);
            var safe = mapper.readTree(read("/api/public/visuals/" + slug));
            assertThat(safe.get("scenes")).hasSize(8);
            assertThat(safe.toString())
                    .doesNotContain("PRIVATE_", "SECRET_", id, "locked", "hidden");
            for (int index = 0; index < 8; index++) {
                var scene = safe.at("/scenes/" + index);
                assertThat(scene.get("plots")).hasSize(1);
                assertThat(scene.at("/plots/0/kind").asText())
                        .isEqualTo(types[batch * 8 + index].name());
                String url = scene.get("imageUrl").asText();
                images.add(url);
                assertThat(read(url))
                        .contains("Data &lt;chart&gt;")
                        .doesNotContain("SECRET_", "PRIVATE_");
            }
        }
        var changed = new java.util.ArrayList<>(source);
        var first = new java.util.HashMap<>(source.getFirst());
        first.put("charts", List.of());
        changed.set(0, first);
        send(
                put("/api/workspace/visual-projects/{id}", id),
                Map.of("expectedRevisionNumber", 1, "schemaVersion", 1, "scenes", changed),
                200);
        assertThat(read(images.getFirst())).contains("Data &lt;chart&gt;");
        send(
                post("/api/workspace/visual-projects/{id}/publication/unpublish", id),
                Map.of("expectedPublicationRevisionNumber", 2),
                200);
        for (String url : images) {
            mvc.perform(get(url))
                    .andExpect(status().isNotFound())
                    .andExpect(header().string("Cache-Control", "no-store"));
        }
    }

    @Test
    void groupsRelationsAndExplanationHaveOneVisibilityPolicyAndImmutablePins() throws Exception {
        var from =
                new java.util.HashMap<String, Object>(
                        Map.of(
                                "id",
                                "PRIVATE_FROM",
                                "type",
                                "SEMANTIC_NODE",
                                "content",
                                "Browser",
                                "x",
                                80,
                                "y",
                                300,
                                "width",
                                220,
                                "height",
                                140,
                                "layer",
                                0,
                                "locked",
                                false,
                                "hidden",
                                false));
        from.put("explanation", "Approved <script> remains plain text.");
        var to =
                Map.of(
                        "id",
                        "PRIVATE_TO",
                        "type",
                        "SEMANTIC_NODE",
                        "content",
                        "Server",
                        "x",
                        740,
                        "y",
                        300,
                        "width",
                        220,
                        "height",
                        140,
                        "layer",
                        1,
                        "locked",
                        false,
                        "hidden",
                        false);
        var secret =
                new java.util.HashMap<String, Object>(
                        Map.of(
                                "id",
                                "PRIVATE_SECRET",
                                "type",
                                "TEXT",
                                "content",
                                "SECRET_NODE",
                                "x",
                                80,
                                "y",
                                1500,
                                "width",
                                220,
                                "height",
                                140,
                                "layer",
                                2,
                                "locked",
                                false,
                                "hidden",
                                false));
        secret.put("explanation", "SECRET_DESCRIPTION");
        var group =
                Map.of(
                        "id",
                        "PRIVATE_GROUP",
                        "label",
                        "Visible group",
                        "elementIds",
                        List.of("PRIVATE_FROM", "PRIVATE_TO"),
                        "locked",
                        false,
                        "hidden",
                        false);
        var concealed =
                Map.of(
                        "id",
                        "PRIVATE_HIDDEN_GROUP",
                        "label",
                        "SECRET_GROUP",
                        "elementIds",
                        List.of("PRIVATE_SECRET"),
                        "locked",
                        false,
                        "hidden",
                        true);
        var source =
                new java.util.HashMap<String, Object>(
                        Map.of(
                                "id",
                                "PRIVATE_SCENE",
                                "width",
                                1080,
                                "height",
                                1920,
                                "durationMillis",
                                4000,
                                "elements",
                                List.of(from, to, secret),
                                "connections",
                                List.of(
                                        Map.of(
                                                "id",
                                                "PRIVATE_EDGE",
                                                "fromElementId",
                                                "PRIVATE_FROM",
                                                "toElementId",
                                                "PRIVATE_TO",
                                                "label",
                                                "Request & <edge>"),
                                        Map.of(
                                                "id",
                                                "PRIVATE_SECRET_EDGE",
                                                "fromElementId",
                                                "PRIVATE_TO",
                                                "toElementId",
                                                "PRIVATE_SECRET",
                                                "label",
                                                "SECRET_RELATION")),
                                "animations",
                                List.of(
                                        Map.of(
                                                "id",
                                                "PRIVATE_MOTION",
                                                "targetType",
                                                "ELEMENT",
                                                "targetId",
                                                "PRIVATE_FROM",
                                                "property",
                                                "HIGHLIGHT",
                                                "startMillis",
                                                0,
                                                "durationMillis",
                                                1000,
                                                "motionVersion",
                                                1),
                                        Map.of(
                                                "id",
                                                "PRIVATE_HIDDEN_MOTION",
                                                "targetType",
                                                "ELEMENT",
                                                "targetId",
                                                "PRIVATE_SECRET",
                                                "property",
                                                "HIGHLIGHT",
                                                "startMillis",
                                                0,
                                                "durationMillis",
                                                1000,
                                                "motionVersion",
                                                1)),
                                "groups",
                                List.of(group, concealed)));
        var input = Map.of("schemaVersion", 1, "scenes", List.of(source));
        String id =
                mapper.readTree(send(post("/api/workspace/visual-projects"), input, 201))
                        .get("id")
                        .asText();
        mvc.perform(get("/api/workspace/visual-projects/{id}", id))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/workspace/visual-projects/{id}", id).with(owner()))
                .andExpect(jsonPath("$.scenes[0].groups[1].hidden").value(true))
                .andExpect(
                        jsonPath("$.scenes[0].elements[2].explanation")
                                .value("SECRET_DESCRIPTION"));
        String slug = "groups-" + UUID.randomUUID();
        mvc.perform(get("/api/public/visuals/{slug}", slug)).andExpect(status().isNotFound());
        String review = review(id, slug, "PUBLIC", 1, "Diagram");
        String snapshot = publish(id, review, 0);
        String safe = read("/api/public/visuals/" + slug);
        var scene = mapper.readTree(safe).at("/scenes/0");
        assertThat(scene.get("interactions")).hasSize(1);
        assertThat(scene.at("/interactions/0/explanation").asText())
                .isEqualTo("Approved <script> remains plain text.");
        assertThat(scene.at("/motion/cues")).hasSize(1);
        assertThat(scene.get("contentHeight").asInt()).isEqualTo(484);
        assertThat(safe).doesNotContain("PRIVATE_", "SECRET_", id);
        assertThat(scene.has("groups")).isFalse();
        assertThat(scene.has("elementIds")).isFalse();
        assertThat(scene.has("locked")).isFalse();
        String url = image(slug);
        String svg = read(url);
        assertThat(svg)
                .contains("Visible group", "Request &amp;", "&lt;edge&gt;")
                .doesNotContain("PRIVATE_", "SECRET_", "<edge>");
        String doc =
                mapper.readTree(
                                send(
                                        post("/api/workspace/documents"),
                                        Map.of(
                                                "type",
                                                "KNOWLEDGE",
                                                "title",
                                                "Diagram pin",
                                                "contentMarkdown",
                                                "Body",
                                                "knowledgeMaturity",
                                                "SEED"),
                                        201))
                        .get("id")
                        .asText();
        saveArticleVisual(doc, 1, "Diagram pin", "DRAFT", snapshot);
        String docSlug = "group-doc-" + UUID.randomUUID();
        send(
                post("/api/workspace/documents/{id}/publish", doc),
                Map.of("expectedRevisionNumber", 2, "slug", docSlug, "visibility", "PUBLIC"),
                200);
        assertThat(read("/api/public/documents/" + docSlug + "/visuals"))
                .contains("Approved")
                .doesNotContain("SECRET_");
        from.put("explanation", "UNREVIEWED replacement");
        send(
                put("/api/workspace/visual-projects/{id}", id),
                Map.of("expectedRevisionNumber", 1, "schemaVersion", 1, "scenes", List.of(source)),
                200);
        assertThat(read("/api/public/visuals/" + slug))
                .contains("Approved")
                .doesNotContain("UNREVIEWED");
        assertThat(read(url)).isEqualTo(svg);
        send(
                post("/api/workspace/visual-projects/{id}/publication/unpublish", id),
                Map.of("expectedPublicationRevisionNumber", 1),
                200);
        mvc.perform(get(url)).andExpect(status().isNotFound());
        assertThat(read("/api/public/documents/" + docSlug + "/visuals")).isEqualTo("[]");
        for (var bad :
                List.of(
                        Map.of(
                                "id",
                                "bad",
                                "label",
                                "x",
                                "elementIds",
                                List.of("missing"),
                                "locked",
                                false,
                                "hidden",
                                false),
                        Map.of(
                                "id",
                                "bad",
                                "label",
                                "x",
                                "elementIds",
                                List.of("PRIVATE_FROM", "PRIVATE_FROM"),
                                "locked",
                                false,
                                "hidden",
                                false),
                        Map.of(
                                "id",
                                "bad",
                                "label",
                                "x",
                                "elementIds",
                                List.of("PRIVATE_FROM"),
                                "locked",
                                false,
                                "hidden",
                                false,
                                "script",
                                "not allowed"))) {
            source.put("groups", List.of(bad));
            send(post("/api/workspace/visual-projects"), input, 400);
        }
    }

    @Test
    void boundedGraphicsPersistAndPublishWithoutPrivateIdsOrHiddenNarratives() throws Exception {
        var visible = new java.util.HashMap<String, Object>();
        visible.put("id", "PRIVATE_GRAPHIC_ID");
        visible.put("kind", "QUEUE");
        visible.put("x", 80);
        visible.put("y", 1000);
        visible.put("width", 920);
        visible.put("height", 300);
        visible.put("label", "대기 <script> & queue");
        visible.put("unit", "개");
        visible.put("maxValue", 400);
        visible.put("color", "CYAN");
        visible.put("hidden", false);
        visible.put(
                "keyframes",
                List.of(
                        Map.of("timeMillis", 0, "value", 0, "text", "start"),
                        Map.of("timeMillis", 5000, "value", 400, "text", "peak"),
                        Map.of("timeMillis", 45000, "value", 0, "text", "empty")));
        var hidden = new java.util.HashMap<>(visible);
        hidden.put("id", "HIDDEN_GRAPHIC_ID");
        hidden.put("label", "PRIVATE_GRAPHIC_LABEL");
        hidden.put("hidden", true);
        var source = new java.util.HashMap<>(scene("설명용 가정"));
        source.put("durationMillis", 45000);
        source.put("graphics", List.of(visible, hidden));
        var body = Map.of("schemaVersion", 1, "scenes", List.of(source));
        String id =
                mapper.readTree(send(post("/api/workspace/visual-projects"), body, 201))
                        .get("id")
                        .asText();
        mvc.perform(get("/api/workspace/visual-projects/{id}", id).with(owner()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scenes[0].graphics[0].keyframes[1].value").value(400));
        String reviewed = review(id, "bounded-graphics", "PUBLIC", 1, "Queue example");
        String svg =
                mvc.perform(
                                get(
                                                "/api/workspace/visual-projects/{id}/publication/reviews/{review}/scenes/0/export.svg",
                                                id,
                                                reviewed)
                                        .with(owner()))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(svg)
                .contains("&lt;script&gt;", "400")
                .doesNotContain("<script>", "PRIVATE_GRAPHIC_ID", "PRIVATE_GRAPHIC_LABEL");
        String snapshot = publish(id, reviewed, 0);
        String projection =
                mvc.perform(get("/api/public/visuals/bounded-graphics"))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.scenes[0].motion.graphics.length()").value(1))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(projection)
                .contains("QUEUE", "peak")
                .doesNotContain("PRIVATE_GRAPHIC_ID", "HIDDEN_GRAPHIC_ID", "PRIVATE_GRAPHIC_LABEL");
        send(
                post("/api/workspace/visual-projects/{id}/publication/unpublish", id),
                Map.of("expectedPublicationRevisionNumber", 1),
                200);
        mvc.perform(
                        get(
                                "/api/public/visuals/bounded-graphics/snapshots/{snapshot}/scenes/0/export.svg",
                                snapshot))
                .andExpect(status().isNotFound());
        for (Object value : List.of(-1, 400.1, 1000001)) {
            var bad = new java.util.HashMap<>(visible);
            bad.put("keyframes", List.of(Map.of("timeMillis", 0, "value", value, "text", "")));
            source.put("graphics", List.of(bad));
            send(post("/api/workspace/visual-projects"), body, 400);
        }
        for (String field : List.of("url", "path", "style", "script")) {
            var bad = new java.util.HashMap<>(visible);
            bad.put(field, "not allowed");
            source.put("graphics", List.of(bad));
            send(post("/api/workspace/visual-projects"), body, 400);
        }
        var duplicate = new java.util.HashMap<>(visible);
        duplicate.put(
                "keyframes",
                List.of(
                        Map.of("timeMillis", 0, "value", 0, "text", ""),
                        Map.of("timeMillis", 0, "value", 1, "text", "")));
        source.put("graphics", List.of(duplicate));
        send(post("/api/workspace/visual-projects"), body, 400);
    }

    private String review(String id, String slug, String visibility, int revision, String title)
            throws Exception {
        return mapper.readTree(
                        send(
                                post("/api/workspace/visual-projects/{id}/publication/review", id),
                                reviewRequest(slug, visibility, revision, title),
                                200))
                .get("reviewId")
                .asText();
    }

    private String publish(String id, String review, int revision) throws Exception {
        return mapper.readTree(
                        send(
                                post("/api/workspace/visual-projects/{id}/publication/publish", id),
                                Map.of(
                                        "reviewId",
                                        review,
                                        "expectedPublicationRevisionNumber",
                                        revision),
                                200))
                .get("currentSnapshot")
                .get("snapshotId")
                .asText();
    }

    private String read(String path) throws Exception {
        return mvc.perform(get(path))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andReturn()
                .getResponse()
                .getContentAsString();
    }

    private String image(String slug) throws Exception {
        return mapper.readTree(read("/api/public/visuals/" + slug))
                .get("scenes")
                .get(0)
                .get("imageUrl")
                .asText();
    }

    private void edit(String id, String text, int revision) throws Exception {
        send(
                put("/api/workspace/visual-projects/{id}", id),
                Map.of(
                        "expectedRevisionNumber",
                        revision,
                        "schemaVersion",
                        1,
                        "scenes",
                        List.of(scene(text)),
                        "changeReason",
                        "Synthetic revised scene"),
                200);
    }

    @Test
    void generatedOpenApiIncludesTheBoundedPublicContentHeight() throws Exception {
        String json =
                mvc.perform(get("/v3/api-docs").with(owner()))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        var property =
                mapper.readTree(json)
                        .at(
                                "/components/schemas/VisualPublicationSceneView/properties/contentHeight");
        assertThat(property.isMissingNode()).isFalse();
        assertThat(property.get("minimum").asInt()).isEqualTo(320);
        assertThat(property.get("maximum").asInt()).isEqualTo(1920);
        var schema = mapper.readTree(json).at("/components/schemas");
        assertThat(schema.at("/VisualScenePayload/properties/groups/maxItems").asInt())
                .isEqualTo(20);
        assertThat(schema.at("/VisualElementPayload/properties/explanation/maxLength").asInt())
                .isEqualTo(500);
        assertThat(schema.at("/VisualConnectionPayload/properties/label/maxLength").asInt())
                .isEqualTo(80);
        assertThat(schema.at("/VisualPublicationSceneView/properties/interactions").isMissingNode())
                .isFalse();
        assertThat(schema.at("/VisualInteraction/properties").fieldNames())
                .toIterable()
                .containsExactlyInAnyOrder("x", "y", "width", "height", "label", "explanation");
        assertThat(schema.at("/VisualScenePayload/properties/charts/maxItems").asInt())
                .isEqualTo(6);
        assertThat(schema.at("/VisualDataChart/properties/rows/maxItems").asInt()).isEqualTo(100);
        assertThat(schema.at("/VisualReviewedChartPlot/properties").has("id")).isFalse();
        assertThat(schema.at("/VisualReviewedChartPlot/properties").has("locked")).isFalse();
        assertThat(schema.at("/VisualPublicationSceneView/properties/plots").isMissingNode())
                .isFalse();
        assertThat(
                        mapper.readTree(json)
                                .at("/paths/~1api~1workspace~1visual-chart-preview/post/security")
                                .isMissingNode())
                .isFalse();
        assertThat(schema.at("/VisualScenePayload/properties/simulations/maxItems").asInt())
                .isEqualTo(2);
        assertThat(schema.at("/VisualSimulationInput/properties/values/maxItems").asInt())
                .isEqualTo(16);
        assertThat(schema.at("/VisualSimulationInput/properties/edges/maxItems").asInt())
                .isEqualTo(48);
        assertThat(schema.at("/VisualSimulationInput/properties/operations/maxItems").asInt())
                .isEqualTo(32);
        assertThat(schema.at("/VisualScenePayload/properties/effects/maxItems").asInt())
                .isEqualTo(6);
        assertThat(schema.at("/VisualEffectPathConfig/properties/points/maxItems").asInt())
                .isEqualTo(32);
        assertThat(schema.at("/VisualEffectSpaceConfig/properties/objects/maxItems").asInt())
                .isEqualTo(16);
        assertThat(schema.at("/VisualReviewedEffect/properties").has("id")).isFalse();
        assertThat(schema.at("/VisualReviewedEffect/properties").has("hidden")).isFalse();
        assertThat(schema.at("/VisualReviewedEffect/properties").has("locked")).isFalse();
        assertThat(schema.at("/VisualMotionTimeline/properties/effects").isMissingNode()).isFalse();
        assertThat(schema.at("/VisualEffectPlaygroundConfig/properties/source/maxLength").asInt())
                .isEqualTo(4096);
        assertThat(schema.at("/VisualReviewedSimulation/properties").has("id")).isFalse();
        assertThat(schema.at("/VisualReviewedSimulation/properties").has("locked")).isFalse();
        assertThat(schema.at("/VisualReviewedSimulation/properties").has("hidden")).isFalse();
        java.nio.file.Files.createDirectories(java.nio.file.Path.of("build/generated"));
        java.nio.file.Files.writeString(
                java.nio.file.Path.of("build/generated/visual-diagram-openapi.json"), json);
    }

    @Test
    void approvedMotionPersistsOnlySafeGeometryAndRevokesWithTheSnapshot() throws Exception {
        var from =
                Map.of(
                        "id",
                        "PRIVATE_FROM",
                        "type",
                        "SERVER",
                        "content",
                        "From",
                        "x",
                        100,
                        "y",
                        100,
                        "width",
                        200,
                        "height",
                        200,
                        "layer",
                        0,
                        "locked",
                        false,
                        "hidden",
                        false);
        var to =
                Map.of(
                        "id",
                        "PRIVATE_TO",
                        "type",
                        "SERVER",
                        "content",
                        "To",
                        "x",
                        600,
                        "y",
                        100,
                        "width",
                        200,
                        "height",
                        200,
                        "layer",
                        1,
                        "locked",
                        false,
                        "hidden",
                        false);
        var animation =
                new java.util.HashMap<String, Object>(
                        Map.of(
                                "id",
                                "PRIVATE_MOTION",
                                "targetType",
                                "CONNECTION",
                                "targetId",
                                "PRIVATE_EDGE",
                                "property",
                                "CONNECTION_PROGRESS",
                                "startMillis",
                                0,
                                "durationMillis",
                                1000));
        animation.put("motionVersion", 1);
        animation.put("repeatCount", 2);
        animation.put("color", "GOLD");
        animation.put("direction", "REVERSE");
        var motionScene =
                Map.of(
                        "id",
                        "PRIVATE_SCENE",
                        "width",
                        1080,
                        "height",
                        1920,
                        "durationMillis",
                        5000,
                        "elements",
                        List.of(
                                from,
                                to,
                                Map.of(
                                        "id",
                                        "STATIC_NOTE",
                                        "type",
                                        "TEXT",
                                        "content",
                                        "Static explanation",
                                        "x",
                                        100,
                                        "y",
                                        600,
                                        "width",
                                        400,
                                        "height",
                                        200,
                                        "layer",
                                        2,
                                        "locked",
                                        false,
                                        "hidden",
                                        false),
                                Map.of(
                                        "id",
                                        "PRIVATE_HIDDEN",
                                        "type",
                                        "TEXT",
                                        "content",
                                        "Hidden note",
                                        "x",
                                        100,
                                        "y",
                                        1000,
                                        "width",
                                        400,
                                        "height",
                                        800,
                                        "layer",
                                        3,
                                        "locked",
                                        false,
                                        "hidden",
                                        true)),
                        "connections",
                        List.of(
                                Map.of(
                                        "id",
                                        "PRIVATE_EDGE",
                                        "fromElementId",
                                        "PRIVATE_FROM",
                                        "toElementId",
                                        "PRIVATE_TO")),
                        "animations",
                        List.of(animation));
        String id =
                mapper.readTree(
                                send(
                                        post("/api/workspace/visual-projects"),
                                        Map.of("schemaVersion", 1, "scenes", List.of(motionScene)),
                                        201))
                        .get("id")
                        .asText();
        mvc.perform(get("/api/workspace/visual-projects/{id}", id).with(owner()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scenes[0].animations[0].repeatCount").value(2));
        String slug = "motion-" + UUID.randomUUID();
        String review = review(id, slug, "PUBLIC", 1, "Motion example");
        publish(id, review, 0);
        String publicJson = read("/api/public/visuals/" + slug);
        assertThat(publicJson).doesNotContain("PRIVATE_", "targetId", "animations", id);
        assertThat(mapper.readTree(publicJson).at("/scenes/0/contentHeight").asInt())
                .isEqualTo(820);
        assertThat(mapper.readTree(publicJson).at("/scenes/0/motion/cues/0/x1").asInt())
                .isEqualTo(304);
        assertThat(mapper.readTree(publicJson).at("/scenes/0/motion/cues/0/color").asText())
                .isEqualTo("GOLD");
        assertThat(read(image(slug))).doesNotContain("<animate", "PRIVATE_");
        send(
                post("/api/workspace/visual-projects/{id}/publication/unpublish", id),
                Map.of("expectedPublicationRevisionNumber", 1),
                200);
        mvc.perform(get("/api/public/visuals/" + slug)).andExpect(status().isNotFound());
        animation.put("color", "url(javascript:alert(1))");
        send(
                post("/api/workspace/visual-projects"),
                Map.of("schemaVersion", 1, "scenes", List.of(motionScene)),
                400);
    }

    @Test
    void previewPublicationAndExportsShareImmutableBytesWithoutPrivateJsonAndStaleReviewIsRejected()
            throws Exception {
        String id = project("Reviewed 한글 <svg>");
        mvc.perform(get("/api/workspace/visual-projects/{id}/publication", id).with(owner()))
                .andExpect(jsonPath("$.publicationRevisionNumber").value(0))
                .andExpect(jsonPath("$.currentSnapshot").isEmpty());
        String review = review(id, "reviewed-visual", "PUBLIC", 1, "Reviewed title");
        mvc.perform(get("/api/public/visuals/reviewed-visual")).andExpect(status().isNotFound());
        String preview =
                mvc.perform(
                                get(
                                                "/api/workspace/visual-projects/{id}/publication/reviews/{review}/scenes/0/export.svg",
                                                id,
                                                review)
                                        .with(owner()))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        publish(id, review, 0);
        String json = read("/api/public/visuals/reviewed-visual");
        assertThat(json)
                .contains("Reviewed title", "Browser sends request")
                .doesNotContain(
                        id,
                        review,
                        "SECRET_SCENE",
                        "SECRET_ELEMENT",
                        "123456",
                        "projectJson",
                        "<svg",
                        "revisionNumber");
        String url = image("reviewed-visual");
        assertThat(read(url)).isEqualTo(preview);
        edit(id, "SECRET_WORKING_TEXT", 1);
        assertThat(read(url)).isEqualTo(preview).doesNotContain("SECRET_WORKING_TEXT");
        send(
                post("/api/workspace/visual-projects/{id}/publication/publish", id),
                Map.of("reviewId", review, "expectedPublicationRevisionNumber", 1),
                409);
        String staleReview = review(id, "reviewed-visual", "PUBLIC", 2, "Second title");
        edit(id, "Another private edit", 2);
        send(
                post("/api/workspace/visual-projects/{id}/publication/publish", id),
                Map.of("reviewId", staleReview, "expectedPublicationRevisionNumber", 1),
                409);
        assertThat(read("/api/public/visuals/reviewed-visual"))
                .contains("Reviewed title")
                .doesNotContain("Second title");
    }

    @Test
    void documentPinsSurviveNewPublicationButAllRevokedVersionsStayHiddenAfterRepublish()
            throws Exception {
        String id = project("old visible scene");
        String old = publish(id, review(id, "pinned-visual", "PUBLIC", 1, "Old title"), 0);
        String oldUrl = image("pinned-visual");
        String doc =
                mapper.readTree(
                                send(
                                        post("/api/workspace/documents"),
                                        Map.of(
                                                "type",
                                                "KNOWLEDGE",
                                                "title",
                                                "Visual doc",
                                                "contentMarkdown",
                                                "Body",
                                                "knowledgeMaturity",
                                                "SEED"),
                                        201))
                        .get("id")
                        .asText();
        saveArticleVisual(doc, 1, "Visual doc", "DRAFT", old);
        send(
                post("/api/workspace/documents/{id}/publish", doc),
                Map.of(
                        "expectedRevisionNumber",
                        2,
                        "slug",
                        "visual-document",
                        "visibility",
                        "PUBLIC"),
                200);
        assertThat(read("/api/public/documents/visual-document/visuals")).contains("Old title");
        edit(id, "new scene", 1);
        publish(id, review(id, "pinned-visual", "PUBLIC", 2, "New title"), 1);
        assertThat(read("/api/public/visuals/pinned-visual")).contains("New title");
        assertThat(read("/api/public/documents/visual-document/visuals"))
                .contains("Old title")
                .doesNotContain("New title");
        send(
                post("/api/workspace/visual-projects/{id}/publication/unpublish", id),
                Map.of("expectedPublicationRevisionNumber", 2),
                200);
        mvc.perform(get(oldUrl)).andExpect(status().isNotFound());
        assertThat(read("/api/public/documents/visual-document/visuals")).isEqualTo("[]");
        publish(id, review(id, "pinned-visual", "PUBLIC", 2, "Returned title"), 3);
        mvc.perform(get(oldUrl)).andExpect(status().isNotFound());
        assertThat(read("/api/public/documents/visual-document/visuals")).isEqualTo("[]");
        String latest =
                mapper.readTree(
                                mvc.perform(
                                                get(
                                                                "/api/workspace/visual-projects/{id}/publication",
                                                                id)
                                                        .with(owner()))
                                        .andReturn()
                                        .getResponse()
                                        .getContentAsString())
                        .get("currentSnapshot")
                        .get("snapshotId")
                        .asText();
        saveArticleVisual(doc, 3, "Visual doc", "PUBLISHED", latest);
        assertThat(read("/api/public/documents/visual-document/visuals"))
                .contains("Returned title");
        send(
                post("/api/workspace/documents/{id}/unpublish", doc),
                Map.of("expectedRevisionNumber", 4),
                200);
        mvc.perform(get("/api/public/documents/visual-document/visuals"))
                .andExpect(status().isNotFound());
    }

    @Test
    void unlistedReviewIsRejectedAndLegacyVisualIsNotPublic() throws Exception {
        String id = project("visibility scene");
        publish(id, review(id, "visibility-visual", "PUBLIC", 1, "Visible"), 0);
        String oldUrl = image("visibility-visual");
        send(
                post("/api/workspace/visual-projects/{id}/publication/review", id),
                reviewRequest("visibility-visual", "UNLISTED", 1, "Direct only"),
                400);
        assertThat(read("/api/public/visuals/visibility-visual")).contains("Visible");

        jdbc.sql(
                        "UPDATE visual_publications SET visibility='UNLISTED' WHERE project_id=CAST(:id AS uuid)")
                .param("id", id)
                .update();
        jdbc.sql(
                        "UPDATE published_visual_snapshots SET visibility='UNLISTED' WHERE project_id=CAST(:id AS uuid) AND review_id IS NOT NULL")
                .param("id", id)
                .update();
        mvc.perform(get("/api/public/visuals/visibility-visual")).andExpect(status().isNotFound());
        mvc.perform(get(oldUrl)).andExpect(status().isNotFound());
        assertThat(read("/api/public/visuals")).doesNotContain("visibility-visual");
        String candidates =
                mvc.perform(get("/api/workspace/visual-publications/candidates").with(owner()))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(candidates).doesNotContain("visibility-visual");
    }

    @Test
    void concurrentDocumentPublishAndVisualWithdrawalCannotLeaveAVisiblePin() throws Exception {
        String id = project("concurrent pin");
        String snapshot =
                publish(id, review(id, "concurrent-visual", "PUBLIC", 1, "Concurrent"), 0);
        String image = image("concurrent-visual");
        String doc =
                mapper.readTree(
                                send(
                                        post("/api/workspace/documents"),
                                        Map.of(
                                                "type",
                                                "KNOWLEDGE",
                                                "title",
                                                "Concurrent doc",
                                                "contentMarkdown",
                                                "Body",
                                                "knowledgeMaturity",
                                                "SEED"),
                                        201))
                        .get("id")
                        .asText();
        saveArticleVisual(doc, 1, "Concurrent doc", "DRAFT", snapshot);
        var gate = new java.util.concurrent.CountDownLatch(1);
        try (var executor = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var documentPublish =
                    executor.submit(
                            () -> {
                                gate.await();
                                return send(
                                        post("/api/workspace/documents/{id}/publish", doc),
                                        Map.of(
                                                "expectedRevisionNumber",
                                                2,
                                                "slug",
                                                "concurrent-visual-document",
                                                "visibility",
                                                "PUBLIC"),
                                        200);
                            });
            var withdrawal =
                    executor.submit(
                            () -> {
                                gate.await();
                                return send(
                                        post(
                                                "/api/workspace/visual-projects/{id}/publication/unpublish",
                                                id),
                                        Map.of("expectedPublicationRevisionNumber", 1),
                                        200);
                            });
            gate.countDown();
            documentPublish.get(20, java.util.concurrent.TimeUnit.SECONDS);
            withdrawal.get(20, java.util.concurrent.TimeUnit.SECONDS);
        }
        assertThat(read("/api/public/documents/concurrent-visual-document/visuals"))
                .isEqualTo("[]");
        mvc.perform(get(image)).andExpect(status().isNotFound());
    }

    private void saveArticleVisual(
            String article, int revision, String title, String lifecycle, String snapshot)
            throws Exception {
        send(
                put("/api/workspace/documents/{id}", article),
                Map.of(
                        "expectedRevisionNumber", revision,
                        "title", title,
                        "contentMarkdown", "Body",
                        "lifecycle", lifecycle,
                        "links", Map.of("visualIds", List.of(snapshot))),
                200);
    }

    @Test
    void authorizationMetadataTamperingBoundsAndConcurrentPublicationFailClosed() throws Exception {
        String id = project("security scene");
        String path = "/api/workspace/visual-projects/" + id + "/publication/review";
        var body = reviewRequest("security-visual", "PUBLIC", 1, "Security");
        mvc.perform(
                        post(path)
                                .with(csrf())
                                .contentType("application/json")
                                .content(mapper.writeValueAsString(body)))
                .andExpect(status().isUnauthorized());
        mvc.perform(
                        post(path)
                                .with(owner())
                                .contentType("application/json")
                                .content(mapper.writeValueAsString(body)))
                .andExpect(status().isForbidden());
        mvc.perform(
                        post(path)
                                .with(actor("987654"))
                                .with(csrf())
                                .contentType("application/json")
                                .content(mapper.writeValueAsString(body)))
                .andExpect(status().isNotFound());
        mvc.perform(
                        post(path)
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content("null"))
                .andExpect(status().isBadRequest());
        var invalid = new java.util.HashMap<>(body);
        invalid.put("scenes", List.of(Map.of("sceneIndex", 0, "caption", "", "transcript", "")));
        send(post(path), invalid, 400);
        String legacyReview = review(id, "security-visual", "PUBLIC", 1, "Legacy renderer");
        jdbc.sql(
                        "UPDATE visual_publication_reviews SET renderer_version='static-svg-v1' WHERE id=:id")
                .param("id", UUID.fromString(legacyReview))
                .update();
        send(
                post("/api/workspace/visual-projects/{id}/publication/publish", id),
                Map.of("reviewId", legacyReview, "expectedPublicationRevisionNumber", 0),
                409);
        String review = review(id, "security-visual", "PUBLIC", 1, "Security");
        send(
                post("/api/workspace/visual-projects/{id}/publication/publish", id),
                Map.of(
                        "reviewId",
                        review,
                        "expectedPublicationRevisionNumber",
                        0,
                        "title",
                        "UNREVIEWED"),
                400);
        var gate = new java.util.concurrent.CountDownLatch(1);
        try (var executor = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            java.util.concurrent.Callable<Integer> command =
                    () -> {
                        gate.await();
                        return mvc.perform(
                                        post(
                                                        "/api/workspace/visual-projects/{id}/publication/publish",
                                                        id)
                                                .with(owner())
                                                .with(csrf())
                                                .contentType("application/json")
                                                .content(
                                                        mapper.writeValueAsString(
                                                                Map.of(
                                                                        "reviewId",
                                                                        review,
                                                                        "expectedPublicationRevisionNumber",
                                                                        0))))
                                .andReturn()
                                .getResponse()
                                .getStatus();
                    };
            var first = executor.submit(command);
            var second = executor.submit(command);
            gate.countDown();
            assertThat(
                            List.of(
                                    first.get(20, java.util.concurrent.TimeUnit.SECONDS),
                                    second.get(20, java.util.concurrent.TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        }
        assertThat(read("/api/public/visuals/security-visual"))
                .contains("Security")
                .doesNotContain("UNREVIEWED");
        assertThat(
                        jdbc.sql(
                                        "SELECT count(*) FROM published_visual_snapshots WHERE project_id=:id AND review_id IS NOT NULL")
                                .param("id", UUID.fromString(id))
                                .query(Integer.class)
                                .single())
                .isEqualTo(1);
        mvc.perform(get("/v3/api-docs"))
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/visual-projects/{id}/publication/review'].post.security[0].ownerSession")
                                .exists())
                .andExpect(
                        jsonPath("$.paths['/api/public/visuals/{slug}'].get.security")
                                .doesNotExist())
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/visual-projects/{id}/publication/publish'].post.requestBody.content['application/json'].schema['$ref']")
                                .value("#/components/schemas/VisualPublicationPublishRequest"))
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/documents/{documentId}/publish'].post.requestBody.content['application/json'].schema['$ref']")
                                .value("#/components/schemas/PublishDocumentRequest"))
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.VisualPublicationPublishRequest.properties.reviewId")
                                .exists())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.VisualPublicationPublishRequest.properties.slug")
                                .doesNotExist())
                .andExpect(
                        jsonPath("$.components.schemas.PublishDocumentRequest.properties.slug")
                                .exists())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.VisualPublicationReviewRequest.properties.scenes")
                                .exists())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.UpdateDocumentRequest.properties.expectedRevisionNumber")
                                .exists());
    }
}
