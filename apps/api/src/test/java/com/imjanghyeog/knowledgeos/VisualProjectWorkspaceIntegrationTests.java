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

import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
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
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Testcontainers
@ActiveProfiles("production")
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
@SpringBootTest(
        properties = {
            "DB_URL=jdbc:postgresql://invalid/overridden-by-service-connection",
            "DB_USERNAME=test",
            "DB_PASSWORD=test",
            "knowledge-os.identity.owner-id=123456",
            "knowledge-os.identity.application-base-url=https://knowledge.example.test",
            "knowledge-os.identity.owner-password-hash=$2a$12$a8XEjZMky1WnEzUMGIInSeed0fiiG8nDQRyKSJIukYtJNHmlSZMFS"
        })
class VisualProjectWorkspaceIntegrationTests {

    private static final String API_PATH = "/api/workspace/visual-projects";

    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mockMvc;
    @Autowired private JdbcClient jdbcClient;

    @BeforeEach
    void clearVisualProjects() {
        jdbcClient
                .sql("DELETE FROM audit_events WHERE target_type = 'VISUAL_EXPLANATION_PROJECT'")
                .update();
        jdbcClient.sql("DELETE FROM published_visual_snapshots").update();
        jdbcClient.sql("DELETE FROM visual_publications").update();
        jdbcClient.sql("DELETE FROM visual_explanation_project_revisions").update();
        jdbcClient.sql("DELETE FROM visual_explanation_projects").update();
    }

    @Test
    void ownerCreatesListsReadsAndUpdatesPrivateVisualProject() throws Exception {
        MvcResult created = createProject("initial-scene-body", "create-correlation");
        String id = JsonTestValues.stringValue(created.getResponse().getContentAsString(), "id");

        mockMvc.perform(get(API_PATH).with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(id))
                .andExpect(jsonPath("$.items[0].visibility").value("PRIVATE"))
                .andExpect(jsonPath("$.items[0].scenes").doesNotExist());
        mockMvc.perform(get(API_PATH + "/{id}", id).with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.currentRevisionNumber").value(1))
                .andExpect(jsonPath("$.scenes[0].elements[0].content").value("initial-scene-body"));

        mockMvc.perform(
                        put(API_PATH + "/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .header("X-Correlation-ID", "update-correlation")
                                .contentType("application/json")
                                .content(updateBody(1, "accepted-scene-body")))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.currentRevisionNumber").value(2))
                .andExpect(
                        jsonPath("$.scenes[0].elements[0].content").value("accepted-scene-body"));

        mockMvc.perform(
                        put(API_PATH + "/{id}", id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(updateBody(1, "stale-scene-body")))
                .andExpect(status().isConflict())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.code").value("STALE_PROJECT_REVISION"))
                .andExpect(jsonPath("$.scenes").doesNotExist());
        mockMvc.perform(get(API_PATH + "/{id}", id).with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.scenes[0].elements[0].content").value("accepted-scene-body"));
    }

    @Test
    void anonymousAndNonOwnerResponsesCannotRevealProjectExistence() throws Exception {
        String id =
                JsonTestValues.stringValue(
                        createProject("owner-private-body", "create-correlation")
                                .getResponse()
                                .getContentAsString(),
                        "id");
        String missingId = "00000000-0000-0000-0000-000000000001";

        mockMvc.perform(get(API_PATH + "/{id}", id))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));
        mockMvc.perform(
                        post(API_PATH)
                                .with(csrf())
                                .contentType("application/json")
                                .content(createBody("anonymous-body", 1080)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));
        mockMvc.perform(
                        post(API_PATH)
                                .with(nonOwnerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(createBody("non-owner-create-body", 1080)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("OWNER_ACCESS_REQUIRED"));
        mockMvc.perform(
                        post(API_PATH)
                                .with(ownerLogin())
                                .contentType("application/json")
                                .content(createBody("missing-csrf-body", 1080)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("CSRF_TOKEN_INVALID"));

        MvcResult existing =
                mockMvc.perform(
                                get(API_PATH + "/{id}", id)
                                        .with(nonOwnerLogin())
                                        .header("X-Correlation-ID", "non-owner-detail"))
                        .andExpect(status().isForbidden())
                        .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                        .andExpect(jsonPath("$.code").value("OWNER_ACCESS_REQUIRED"))
                        .andReturn();
        MvcResult missing =
                mockMvc.perform(
                                get(API_PATH + "/{id}", missingId)
                                        .with(nonOwnerLogin())
                                        .header("X-Correlation-ID", "non-owner-detail"))
                        .andExpect(status().isForbidden())
                        .andExpect(jsonPath("$.code").value("OWNER_ACCESS_REQUIRED"))
                        .andReturn();
        assertThat(existing.getResponse().getContentAsString())
                .isEqualTo(missing.getResponse().getContentAsString())
                .doesNotContain("owner-private-body", id);

        MvcResult existingUpdate = nonOwnerUpdate(id);
        MvcResult missingUpdate = nonOwnerUpdate(missingId);
        assertThat(existingUpdate.getResponse().getContentAsString())
                .isEqualTo(missingUpdate.getResponse().getContentAsString())
                .doesNotContain("owner-private-body", id);
    }

    @Test
    void createCannotElevateServerOwnedLifecycleOrVisibility() throws Exception {
        String body =
                createBody("private-despite-input", 1080)
                        .replace(
                                "\"schemaVersion\":1,",
                                """
                        "schemaVersion":1,
                        "visibility":"PUBLIC",
                        "lifecycle":"PUBLISHED",
                        "id":"00000000-0000-0000-0000-000000000001",
                        """);

        mockMvc.perform(
                        post(API_PATH)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.visibility").value("PRIVATE"))
                .andExpect(jsonPath("$.lifecycle").value("DRAFT"))
                .andExpect(
                        jsonPath("$.id")
                                .value(
                                        org.hamcrest.Matchers.not(
                                                "00000000-0000-0000-0000-000000000001")));
    }

    @Test
    void generatedOpenApiDefinesExactOwnerOnlyVisualProjectContract() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.components.securitySchemes.ownerSession").exists())
                .andExpect(jsonPath("$.paths['/api/workspace/visual-projects'].post").exists())
                .andExpect(jsonPath("$.paths['/api/workspace/visual-projects'].get").exists())
                .andExpect(
                        jsonPath("$.paths['/api/workspace/visual-projects/{projectId}'].get")
                                .exists())
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/visual-projects/{projectId}'].put.responses['409']")
                                .exists())
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/visual-projects'].post.security[0].ownerSession")
                                .exists())
                .andExpect(
                        jsonPath("$.components.schemas.CreateVisualProjectRequest.properties.id")
                                .doesNotExist())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.CreateVisualProjectRequest.properties.visibility")
                                .doesNotExist())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.CreateVisualProjectRequest.properties.lifecycle")
                                .doesNotExist())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.UpdateVisualProjectRequest.properties.expectedRevisionNumber")
                                .exists())
                .andExpect(
                        jsonPath("$.components.schemas.WorkspaceVisualProject.properties.scenes")
                                .exists())
                .andExpect(
                        jsonPath(
                                        "$.components.schemas.WorkspaceVisualProjectSummary.properties.scenes")
                                .doesNotExist())
                .andExpect(
                        jsonPath("$.components.schemas.VisualProjectError.properties.code")
                                .exists());
    }

    @Test
    void validationFailureDoesNotLogOrReturnProjectBody(CapturedOutput output) throws Exception {
        String marker = "never-log-visual-project-body";

        MvcResult result =
                mockMvc.perform(
                                post(API_PATH)
                                        .with(ownerLogin())
                                        .with(csrf())
                                        .header("X-Correlation-ID", "invalid-project-correlation")
                                        .contentType("application/json")
                                        .content(createBody(marker, 1079)))
                        .andExpect(status().isBadRequest())
                        .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                        .andExpect(jsonPath("$.code").value("INVALID_DIMENSIONS"))
                        .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain(marker);
        assertThat(output.getOut()).doesNotContain(marker);
        assertThat(
                        jdbcClient
                                .sql("SELECT COUNT(*) FROM visual_explanation_projects")
                                .query(Integer.class)
                                .single())
                .isZero();
    }

    private MvcResult createProject(String bodyMarker, String correlationId) throws Exception {
        return mockMvc.perform(
                        post(API_PATH)
                                .with(ownerLogin())
                                .with(csrf())
                                .header("X-Correlation-ID", correlationId)
                                .contentType("application/json")
                                .content(createBody(bodyMarker, 1080)))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(header().string("X-Correlation-ID", correlationId))
                .andExpect(jsonPath("$.visibility").value("PRIVATE"))
                .andExpect(jsonPath("$.lifecycle").value("DRAFT"))
                .andExpect(jsonPath("$.currentRevisionNumber").value(1))
                .andReturn();
    }

    private MvcResult nonOwnerUpdate(String id) throws Exception {
        return mockMvc.perform(
                        put(API_PATH + "/{id}", id)
                                .with(nonOwnerLogin())
                                .with(csrf())
                                .header("X-Correlation-ID", "non-owner-update")
                                .contentType("application/json")
                                .content(updateBody(1, "non-owner-body")))
                .andExpect(status().isForbidden())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.code").value("OWNER_ACCESS_REQUIRED"))
                .andReturn();
    }

    private static String createBody(String bodyMarker, int sceneWidth) {
        return """
                {
                  "schemaVersion":1,
                  "scenes":[{
                    "id":"scene-1","width":%d,"height":1920,"durationMillis":5000,
                    "elements":[{
                      "id":"node-1","type":"SEMANTIC_NODE","content":"%s",
                      "x":80,"y":230,"width":220,"height":116,"layer":1,
                      "locked":false,"hidden":false
                    }],
                    "connections":[],"animations":[]
                  }]
                }
                """
                .formatted(sceneWidth, bodyMarker);
    }

    private static String updateBody(int expectedRevisionNumber, String bodyMarker) {
        return createBody(bodyMarker, 1080)
                .replace(
                        "\"schemaVersion\":1,",
                        "\"expectedRevisionNumber\":"
                                + expectedRevisionNumber
                                + ",\"schemaVersion\":1,\"changeReason\":\"Editor save\",");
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
