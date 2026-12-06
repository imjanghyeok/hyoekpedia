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

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.Set;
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
            "knowledge-os.identity.owner-password-hash=$2a$12$a8XEjZMky1WnEzUMGIInSeed0fiiG8nDQRyKSJIukYtJNHmlSZMFS",
        })
class PublicProjectIntegrationTests {

    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mockMvc;

    @Autowired private JdbcClient jdbcClient;

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void showcaseUsesExplicitSnapshotAndCoverRevocation() throws Exception {
        String id = createProject("showcase-snapshot");
        var content = new java.util.HashMap<String, Object>();
        content.put("category", "Service");
        content.put("period", "2026");
        content.put("intro", "Reviewed introduction");
        content.put("description", "Service description");
        content.put("team", "Solo");
        content.put("role", "Developer");
        content.put("process", "Iterative");
        content.put("technologyUses", List.of(Map.of("name", "Java", "usage", "API")));
        content.put("contributions", List.of("Implemented publication"));
        content.put("learning", "Snapshot boundaries");
        content.put(
                "links",
                List.of(
                        Map.of(
                                "label",
                                "Repository",
                                "url",
                                "https://github.com/example/project")));
        content.put("startedYear", 2026);
        content.put("sortOrder", 0);
        content.put("image", "example-cover.png");
        content.put("caption", "Project logo");
        content.put("imageSource", "https://github.com/example/project");
        content.put("icon", true);
        mockMvc.perform(get(projectUrl(id) + "/showcase")).andExpect(status().isUnauthorized());
        mockMvc.perform(
                        put(projectUrl(id) + "/showcase")
                                .with(owner())
                                .contentType("application/json")
                                .content("{}"))
                .andExpect(status().isForbidden());
        write(
                "PUT",
                projectUrl(id) + "/showcase",
                Map.of("content", content, "expectedRevisionNumber", revision(id)),
                200);
        write(
                "PUT",
                projectUrl(id) + "/showcase",
                Map.of("content", content, "expectedRevisionNumber", 1),
                409);
        mockMvc.perform(get("/api/public/projects/showcase-snapshot/cover"))
                .andExpect(status().isNotFound());
        editProject(id, "showcase-snapshot", "PUBLIC", "Showcase");
        publishProject(id);
        var first =
                mockMvc.perform(get("/api/public/projects/showcase-snapshot"))
                        .andExpect(jsonPath("$.showcase.intro").value("Reviewed introduction"))
                        .andExpect(jsonPath("$.claims").doesNotExist())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        var date = mapper.readTree(first).get("publishedAt").asText();
        mockMvc.perform(get("/api/public/projects/showcase-snapshot/cover"))
                .andExpect(status().isOk());
        content.put("intro", "PRIVATE_UNPUBLISHED_INTRO");
        write(
                "PUT",
                projectUrl(id) + "/showcase",
                Map.of("content", content, "expectedRevisionNumber", revision(id)),
                200);
        var old =
                mockMvc.perform(get("/api/public/projects/showcase-snapshot"))
                        .andExpect(jsonPath("$.showcase.intro").value("Reviewed introduction"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(old).doesNotContain("PRIVATE_UNPUBLISHED_INTRO");
        content.put("links", List.of(Map.of("label", "Unsafe", "url", "javascript:alert(1)")));
        write(
                "PUT",
                projectUrl(id) + "/showcase",
                Map.of("content", content, "expectedRevisionNumber", revision(id)),
                400);
        content.put(
                "links",
                List.of(
                        Map.of(
                                "label",
                                "Repository",
                                "url",
                                "https://github.com/example/project")));
        content.put("image", "../../secret.png");
        write(
                "PUT",
                projectUrl(id) + "/showcase",
                Map.of("content", content, "expectedRevisionNumber", revision(id)),
                400);
        publishProject(id);
        mockMvc.perform(get("/api/public/projects/showcase-snapshot"))
                .andExpect(jsonPath("$.publishedAt").value(date));
        editProject(id, "showcase-snapshot", "PRIVATE", "Showcase");
        mockMvc.perform(get("/api/public/projects/showcase-snapshot/cover"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/v3/api-docs").with(owner()))
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/projects/{id}/showcase'].put.security[0].ownerSession")
                                .exists())
                .andExpect(jsonPath("$.paths['/api/public/projects/{slug}/cover'].get").exists());
    }

    @Test
    void snapshotsAreExplicitAndPrivacyReturnNeverReactivatesThem() throws Exception {
        String id = createProject("public-snapshot");
        mockMvc.perform(get("/api/public/projects/public-snapshot"))
                .andExpect(status().isNotFound());
        editProject(id, "public-snapshot", "PUBLIC", "Reviewed project");
        publishProject(id);
        mockMvc.perform(get("/api/public/projects/public-snapshot"))
                .andExpect(jsonPath("$.name").value("Reviewed project"));
        editProject(id, "public-snapshot", "PUBLIC", "Unpublished working name");
        mockMvc.perform(get("/api/public/projects/public-snapshot"))
                .andExpect(jsonPath("$.name").value("Reviewed project"));
        editProject(id, "public-snapshot", "PRIVATE", "Unpublished working name");
        mockMvc.perform(get("/api/public/projects/public-snapshot"))
                .andExpect(status().isNotFound());
        editProject(id, "public-snapshot", "PUBLIC", "Unpublished working name");
        mockMvc.perform(get("/api/public/projects/public-snapshot"))
                .andExpect(status().isNotFound());
        publishProject(id);
        mockMvc.perform(get("/api/public/projects/public-snapshot"))
                .andExpect(jsonPath("$.name").value("Unpublished working name"));
        write(
                "POST",
                projectUrl(id) + "/unpublish",
                Map.of("expectedRevisionNumber", revision(id)),
                200);
        editProject(id, "public-snapshot", "PUBLIC", "Yet another draft");
        mockMvc.perform(get("/api/public/projects/public-snapshot"))
                .andExpect(status().isNotFound());
        publishProject(id);
        write(
                "POST",
                projectUrl(id) + "/archive",
                Map.of("expectedRevisionNumber", revision(id)),
                200);
        mockMvc.perform(get("/api/public/projects/public-snapshot"))
                .andExpect(status().isNotFound());
    }

    @Test
    void stalePreviewAndAuthorityAreFailClosed() throws Exception {
        String id = createProject("preview-safety");
        editProject(id, "preview-safety", "PUBLIC", "Preview project");
        var preview = readOwner(projectUrl(id) + "/publication-preview");
        write(
                "POST",
                projectUrl(id) + "/publish",
                Map.of(
                        "expectedRevisionNumber",
                        revision(id),
                        "fingerprint",
                        preview.get("fingerprint").asText(),
                        "ownerAttestsPublic",
                        false),
                400);
        editProject(id, "preview-safety", "PUBLIC", "Updated preview project");
        write(
                "POST",
                projectUrl(id) + "/publish",
                Map.of(
                        "expectedRevisionNumber",
                        revision(id),
                        "fingerprint",
                        preview.get("fingerprint").asText(),
                        "ownerAttestsPublic",
                        true),
                409);
        publishProject(id);
        mockMvc.perform(get("/api/public/projects/preview-safety"))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.repositoryUrl").value("https://github.com/synthetic/project"))
                .andExpect(jsonPath("$.claims").doesNotExist())
                .andExpect(jsonPath("$.sources").doesNotExist())
                .andExpect(jsonPath("$.ownerId").doesNotExist());
        for (String resource : List.of("claims", "sources")) {
            mockMvc.perform(get(projectUrl(id) + "/" + resource).with(owner()))
                    .andExpect(status().isNotFound());
        }
        mockMvc.perform(get(projectUrl(id) + "/publication-preview"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(
                        post(projectUrl(id) + "/publish")
                                .with(owner())
                                .contentType("application/json")
                                .content("{}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/public/projects?page=-1")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/v3/api-docs").with(owner()))
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/projects/{id}/publish'].post.security[0].ownerSession")
                                .exists())
                .andExpect(
                        jsonPath("$.paths['/api/public/projects/{slug}'].get.security")
                                .doesNotExist());
    }

    @Test
    void linkedArticlesDisappearWhenTheOwnerWithdrawsPublication() throws Exception {
        String id = createProject("knowledge-project");
        editProject(id, "knowledge-project", "PUBLIC", "Knowledge project");
        String doc =
                write(
                                "POST",
                                "/api/workspace/documents",
                                Map.of(
                                        "type",
                                        "KNOWLEDGE",
                                        "title",
                                        "Synthetic public knowledge",
                                        "contentMarkdown",
                                        "Fixture body",
                                        "knowledgeMaturity",
                                        "SEED"),
                                201)
                        .get("id")
                        .asText();
        String docUrl = "/api/workspace/documents/" + doc;
        write(
                "POST",
                docUrl + "/publish",
                Map.of(
                        "expectedRevisionNumber",
                        1,
                        "slug",
                        "project-knowledge-reference",
                        "visibility",
                        "PUBLIC"),
                200);
        write(
                "PUT",
                projectUrl(id) + "/knowledge",
                Map.of("expectedRevisionNumber", revision(id), "documentIds", List.of(doc)),
                200);
        publishProject(id);
        mockMvc.perform(get("/api/public/projects/knowledge-project"))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.knowledge[0].url")
                                .value("/knowledge/project-knowledge-reference"));
        write("POST", docUrl + "/unpublish", Map.of("expectedRevisionNumber", 2), 200);
        mockMvc.perform(get("/api/public/projects/knowledge-project"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.knowledge").isEmpty());
    }

    @Test
    void concurrentPublicationOfSamePreviewHasOneWinnerAndStableConflict() throws Exception {
        String id = createProject("concurrent-project");
        editProject(id, "concurrent-project", "PUBLIC", "Concurrent synthetic project");
        var preview = readOwner(projectUrl(id) + "/publication-preview");
        String request =
                mapper.writeValueAsString(
                        Map.of(
                                "expectedRevisionNumber",
                                preview.get("expectedRevisionNumber").asInt(),
                                "fingerprint",
                                preview.get("fingerprint").asText(),
                                "ownerAttestsPublic",
                                true));
        var start = new java.util.concurrent.CountDownLatch(1);
        var ready = new java.util.concurrent.CountDownLatch(2);
        var executor = java.util.concurrent.Executors.newFixedThreadPool(2);
        java.util.concurrent.Callable<Integer> action =
                () -> {
                    ready.countDown();
                    start.await();
                    return mockMvc.perform(
                                    post(projectUrl(id) + "/publish")
                                            .with(owner())
                                            .with(csrf())
                                            .contentType("application/json")
                                            .content(request))
                            .andReturn()
                            .getResponse()
                            .getStatus();
                };
        try {
            var first = executor.submit(action);
            var second = executor.submit(action);
            assertThat(ready.await(5, java.util.concurrent.TimeUnit.SECONDS)).isTrue();
            start.countDown();
            assertThat(
                            List.of(
                                    first.get(10, java.util.concurrent.TimeUnit.SECONDS),
                                    second.get(10, java.util.concurrent.TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        } finally {
            start.countDown();
            executor.shutdownNow();
        }
        mockMvc.perform(get("/api/public/projects/concurrent-project")).andExpect(status().isOk());
    }

    private String projectUrl(String id) {
        return "/api/workspace/projects/" + id;
    }

    private int revision(String id) throws Exception {
        return readOwner(projectUrl(id)).get("currentRevisionNumber").asInt();
    }

    private com.fasterxml.jackson.databind.JsonNode readOwner(String url) throws Exception {
        return mapper.readTree(
                mockMvc.perform(get(url).with(owner()))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString());
    }

    private void editProject(String id, String slug, String visibility, String name)
            throws Exception {
        var body = input(slug);
        body.put("visibility", visibility);
        body.put("name", name);
        body.put("expectedRevisionNumber", revision(id));
        write("PUT", projectUrl(id), body, 200);
    }

    private void publishProject(String id) throws Exception {
        var preview = readOwner(projectUrl(id) + "/publication-preview");
        write(
                "POST",
                projectUrl(id) + "/publish",
                Map.of(
                        "expectedRevisionNumber",
                        preview.get("expectedRevisionNumber").asInt(),
                        "fingerprint",
                        preview.get("fingerprint").asText(),
                        "ownerAttestsPublic",
                        true),
                200);
    }

    private com.fasterxml.jackson.databind.JsonNode write(
            String method, String url, Object body, int expected) throws Exception {
        var request =
                org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request(
                        org.springframework.http.HttpMethod.valueOf(method), url);
        String response =
                mockMvc.perform(
                                request.with(owner())
                                        .with(csrf())
                                        .contentType("application/json")
                                        .content(mapper.writeValueAsString(body)))
                        .andExpect(status().is(expected))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return response.isEmpty() ? mapper.nullNode() : mapper.readTree(response);
    }

    private java.util.Map<String, Object> input(String slug) {
        var body = new java.util.HashMap<String, Object>();
        body.put("name", "Synthetic project");
        body.put("slug", slug);
        body.put("summary", "Test purpose");
        body.put("roleDescription", "Test owner role");
        body.put("periodStart", "2020-01-01");
        body.put("periodEnd", "2020-02-01");
        body.put("repositoryUrl", "https://github.com/synthetic/project");
        return body;
    }

    private String createProject(String slug) throws Exception {
        var response =
                mockMvc.perform(
                                post("/api/workspace/projects")
                                        .with(owner())
                                        .with(csrf())
                                        .header("X-Correlation-ID", "project-correlation")
                                        .contentType("application/json")
                                        .content(mapper.writeValueAsString(input(slug))))
                        .andExpect(status().isCreated())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return mapper.readTree(response).get("id").asText();
    }

    private void save(String id, Map<String, Object> body, int expected) throws Exception {
        mockMvc.perform(
                        put("/api/workspace/projects/" + id)
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(mapper.writeValueAsString(body)))
                .andExpect(status().is(expected));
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
