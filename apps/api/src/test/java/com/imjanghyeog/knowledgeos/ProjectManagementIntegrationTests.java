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

import java.util.List;
import java.util.Map;
import java.util.Set;

import com.fasterxml.jackson.databind.ObjectMapper;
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
class ProjectManagementIntegrationTests {

    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mockMvc;

    @Autowired private JdbcClient jdbcClient;

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void ownerCrudNoopStableSlugRevisionAndArchive() throws Exception {
        String id = createProject("private-project");
        mockMvc.perform(get("/api/workspace/projects/" + id).with(owner()))
                .andExpect(jsonPath("$.visibility").value("PRIVATE"))
                .andExpect(jsonPath("$.currentRevisionNumber").value(1));
        var body = input("private-project");
        body.put("expectedRevisionNumber", 1);
        save(id, body, 200);
        mockMvc.perform(get("/api/workspace/projects/" + id).with(owner()))
                .andExpect(jsonPath("$.currentRevisionNumber").value(1));
        body.put("name", "Updated project");
        body.put("visibility", "PUBLIC");
        save(id, body, 200);
        save(id, body, 409);
        body.put("expectedRevisionNumber", 2);
        body.put("slug", "changed-project");
        save(id, body, 409);
        mockMvc.perform(
                        post("/api/workspace/projects/" + id + "/archive")
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content("{\"expectedRevisionNumber\":2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.archived").value(true));
        body.put("expectedRevisionNumber", 3);
        body.put("slug", "private-project");
        save(id, body, 409);
        assertThat(
                        jdbcClient
                                .sql("SELECT count(*) FROM audit_events WHERE target_id=:id")
                                .param("id", java.util.UUID.fromString(id))
                                .query(Long.class)
                                .single())
                .isZero();
    }

    @Test
    void ownerIsolationCsrfAndDuplicateSlug() throws Exception {
        String id = createProject("isolated-project");
        mockMvc.perform(get("/api/workspace/projects/" + id)).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/workspace/projects/" + id).with(nonOwner()))
                .andExpect(status().isForbidden());
        OAuth2User other =
                new DefaultOAuth2User(
                        Set.of(new SimpleGrantedAuthority(OWNER_AUTHORITY)),
                        Map.of("id", 777777L),
                        "id");
        mockMvc.perform(get("/api/workspace/projects/" + id).with(oauth2Login().oauth2User(other)))
                .andExpect(status().isNotFound());
        mockMvc.perform(
                        post("/api/workspace/projects/" + id + "/archive")
                                .with(owner())
                                .contentType("application/json")
                                .content("{\"expectedRevisionNumber\":1}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(
                        post("/api/workspace/projects")
                                .with(owner())
                                .with(csrf())
                                .contentType("application/json")
                                .content(mapper.writeValueAsString(input("isolated-project"))))
                .andExpect(status().isConflict());
        mockMvc.perform(get("/api/workspace/projects?page=-1").with(owner()))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/public/projects/isolated-project"))
                .andExpect(status().isNotFound());
    }

    @Test
    void validatesRolesDatesAndRepositoryWithoutFetching() throws Exception {
        for (var change :
                List.of(
                        Map.of("roleDescription", ""),
                        Map.of("periodEnd", "2019-01-01"),
                        Map.of("name", "x".repeat(201)),
                        Map.of("repositoryUrl", "https://github.com/owner/repo?token=secret"),
                        Map.of("repositoryUrl", "https://owner:secret@github.com/owner/repo"),
                        Map.of("repositoryUrl", "javascript:alert(1)"),
                        Map.of("slug", "Bad Slug"))) {
            var body = input("invalid-project");
            body.putAll(change);
            mockMvc.perform(
                            post("/api/workspace/projects")
                                    .with(owner())
                                    .with(csrf())
                                    .contentType("application/json")
                                    .content(mapper.writeValueAsString(body)))
                    .andExpect(status().isBadRequest());
        }
        mockMvc.perform(get("/v3/api-docs").with(owner()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paths['/api/workspace/projects/{id}/archive']").exists())
                .andExpect(jsonPath("$.components.schemas.WorkspaceProject").exists());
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
