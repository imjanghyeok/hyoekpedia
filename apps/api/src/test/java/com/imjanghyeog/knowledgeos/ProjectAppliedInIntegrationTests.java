package com.imjanghyeog.knowledgeos;

import static com.imjanghyeog.knowledgeos.admin.application.OwnerIdentityPolicy.OWNER_AUTHORITY;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oauth2Login;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
class ProjectAppliedInIntegrationTests {

    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mockMvc;

    @Autowired private JdbcClient jdbcClient;

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void ownerControlsOrderAndRevisionAndRejectsUnsafeOrForeignReferences() throws Exception {
        String project = createProject("applied-management");
        String first = document("first");
        String second = document("second");
        links(project, List.of(second, first), 200);
        assertThat(
                        readOwner(projectUrl(project) + "/knowledge")
                                .get("knowledge")
                                .get(0)
                                .get("documentId")
                                .asText())
                .isEqualTo(second);
        int saved = revision(project);
        links(project, List.of(second, first), 200);
        assertThat(revision(project)).isEqualTo(saved);
        links(project, List.of(first, first), 400);
        links(project, java.util.Collections.nCopies(51, first), 400);
        links(project, List.of(java.util.UUID.randomUUID().toString()), 400);
        jdbcClient
                .sql("UPDATE documents SET owner_provider_id='999999' WHERE id=CAST(:id AS uuid)")
                .param("id", first)
                .update();
        links(project, List.of(first), 400);
        write(
                "PUT",
                projectUrl(project) + "/knowledge",
                Map.of("expectedRevisionNumber", saved - 1, "documentIds", List.of()),
                409);
        mockMvc.perform(get(projectUrl(project) + "/knowledge"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get(projectUrl(project) + "/knowledge").with(nonOwner()))
                .andExpect(status().isForbidden());
        mockMvc.perform(
                        put(projectUrl(project) + "/knowledge")
                                .with(owner())
                                .contentType("application/json")
                                .content("{}"))
                .andExpect(status().isForbidden());
        links(project, List.of(second), 200);
        mockMvc.perform(get(projectUrl(project) + "/claims").with(owner()))
                .andExpect(status().isNotFound());
        String api =
                mockMvc.perform(get("/v3/api-docs"))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        var schema = mapper.readTree(api);
        assertThat(
                        schema.at("/paths/~1api~1workspace~1projects~1{id}~1knowledge/put/security")
                                .isArray())
                .isTrue();
        assertThat(
                        schema.at("/paths/~1api~1public~1documents~1{slug}~1projects/get/security")
                                .isMissingNode())
                .isTrue();
    }

    @Test
    void explicitPublicationAndRemovalAreSymmetricAndNeverRevealPrivateIdentifiers()
            throws Exception {
        String project = createProject("applied-public");
        String visible = document("Visible concept");
        String hidden = document("SECRET-CONCEPT");
        publishDocument(visible, "visible-concept", "PUBLIC");
        links(project, List.of(hidden, visible), 200);
        assertThat(applied("visible-concept")).isEmpty();
        editProject(project, "applied-public", "PUBLIC", "Public project");
        publishProject(project);
        var detail = publicProject("applied-public");
        assertThat(detail.get("knowledge").size()).isEqualTo(1);
        assertThat(detail.toString())
                .doesNotContain("SECRET-CONCEPT", hidden, visible, project, "documentId");
        assertThat(applied("visible-concept").get(0).get("slug").asText())
                .isEqualTo("applied-public");
        assertThat(applied("visible-concept").toString())
                .doesNotContain(project, "projectId", "total");
        links(project, List.of(hidden), 200);
        assertThat(applied("visible-concept")).isEmpty();
        links(project, List.of(hidden, visible), 200);
        assertThat(applied("visible-concept")).isEmpty();
        assertThat(publicProject("applied-public").get("knowledge")).isEmpty();
        publishProject(project);
        assertThat(applied("visible-concept").size()).isEqualTo(1);
        editProject(project, "applied-public", "PRIVATE", "PRIVATE-PROJECT-NAME");
        assertThat(applied("visible-concept")).isEmpty();
        editProject(project, "applied-public", "PUBLIC", "PRIVATE-PROJECT-NAME");
        assertThat(applied("visible-concept")).isEmpty();
        publishProject(project);
        write(
                "POST",
                projectUrl(project) + "/unpublish",
                Map.of("expectedRevisionNumber", revision(project)),
                200);
        assertThat(applied("visible-concept")).isEmpty();
    }

    @Test
    void canonicalKnowledgeSaveRefreshesTitleButUnlistedAndPrivateNeverLeak() throws Exception {
        String project = createProject("applied-canonical");
        String doc = document("Original title");
        publishDocument(doc, "canonical-concept", "PUBLIC");
        links(project, List.of(doc), 200);
        editProject(project, "applied-canonical", "PUBLIC", "Canonical project");
        publishProject(project);
        String url = "/api/workspace/documents/" + doc;
        write(
                "PUT",
                url,
                Map.of(
                        "expectedRevisionNumber",
                        docRevision(doc),
                        "title",
                        "Updated public title",
                        "contentMarkdown",
                        "SECRET-WORKING-BODY",
                        "lifecycle",
                        "PUBLISHED",
                        "knowledgeMaturity",
                        "SEED"),
                200);
        assertThat(publicProject("applied-canonical").get("knowledge").get(0).get("title").asText())
                .isEqualTo("Updated public title");
        assertThat(publicProject("applied-canonical").toString())
                .doesNotContain("SECRET-WORKING-BODY");
        write("POST", url + "/unpublish", Map.of("expectedRevisionNumber", docRevision(doc)), 200);
        mockMvc.perform(get("/api/public/documents/canonical-concept/projects"))
                .andExpect(status().isNotFound());
        assertThat(publicProject("applied-canonical").get("knowledge")).isEmpty();
        write(
                "PUT",
                url,
                Map.of(
                        "expectedRevisionNumber",
                        docRevision(doc),
                        "title",
                        "New public title",
                        "contentMarkdown",
                        "Synthetic only",
                        "lifecycle",
                        "DRAFT",
                        "knowledgeMaturity",
                        "SEED"),
                200);
        publishDocument(doc, "canonical-concept", "UNLISTED");
        mockMvc.perform(get("/api/public/documents/canonical-concept/projects"))
                .andExpect(status().isNotFound());
        assertThat(publicProject("applied-canonical").get("knowledge")).isEmpty();
        write("POST", url + "/unpublish", Map.of("expectedRevisionNumber", docRevision(doc)), 200);
        publishDocument(doc, "canonical-concept", "PUBLIC");
        assertThat(applied("canonical-concept").size()).isEqualTo(1);
        assertThat(publicProject("applied-canonical").get("knowledge").get(0).get("title").asText())
                .isEqualTo("New public title");
        mockMvc.perform(get(projectUrl(project) + "/claims").with(owner()))
                .andExpect(status().isNotFound());
    }

    @Test
    void previewDetectsDocumentPublicationChangesAndWorkingAdditionStaysPrivate() throws Exception {
        String project = createProject("applied-preview");
        String doc = document("Initially private");
        links(project, List.of(doc), 200);
        editProject(project, "applied-preview", "PUBLIC", "Preview project");
        var preview = readOwner(projectUrl(project) + "/publication-preview");
        publishDocument(doc, "preview-concept", "PUBLIC");
        write(
                "POST",
                projectUrl(project) + "/publish",
                Map.of(
                        "expectedRevisionNumber",
                        preview.get("expectedRevisionNumber").asInt(),
                        "fingerprint",
                        preview.get("fingerprint").asText(),
                        "ownerAttestsPublic",
                        true),
                409);
        publishProject(project);
        String later = document("Later concept");
        publishDocument(later, "later-concept", "PUBLIC");
        links(project, List.of(doc, later), 200);
        assertThat(applied("later-concept")).isEmpty();
        assertThat(publicProject("applied-preview").get("knowledge").size()).isEqualTo(1);
        publishProject(project);
        assertThat(applied("later-concept").size()).isEqualTo(1);
    }

    private String document(String title) throws Exception {
        return write(
                        "POST",
                        "/api/workspace/documents",
                        Map.of(
                                "type",
                                "KNOWLEDGE",
                                "title",
                                title,
                                "contentMarkdown",
                                "Synthetic fixture",
                                "knowledgeMaturity",
                                "SEED"),
                        201)
                .get("id")
                .asText();
    }

    private int docRevision(String id) throws Exception {
        return readOwner("/api/workspace/documents/" + id).get("currentRevisionNumber").asInt();
    }

    private void publishDocument(String id, String slug, String visibility) throws Exception {
        String url = "/api/workspace/documents/" + id;
        write(
                "POST",
                url + "/publish",
                Map.of(
                        "expectedRevisionNumber",
                        docRevision(id),
                        "slug",
                        slug,
                        "visibility",
                        "PUBLIC"),
                200);
        if ("UNLISTED".equals(visibility)) {
            LegacyPublicationFixtures.markDocumentUnlisted(jdbcClient, id);
        }
    }

    private void links(String id, List<String> docs, int expected) throws Exception {
        write(
                "PUT",
                projectUrl(id) + "/knowledge",
                Map.of("expectedRevisionNumber", revision(id), "documentIds", docs),
                expected);
    }

    private com.fasterxml.jackson.databind.JsonNode applied(String slug) throws Exception {
        return mapper.readTree(
                mockMvc.perform(get("/api/public/documents/" + slug + "/projects"))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString());
    }

    private com.fasterxml.jackson.databind.JsonNode publicProject(String slug) throws Exception {
        return mapper.readTree(
                mockMvc.perform(get("/api/public/projects/" + slug))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString());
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
