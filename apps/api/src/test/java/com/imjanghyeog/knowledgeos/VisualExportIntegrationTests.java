package com.imjanghyeog.knowledgeos;

import static com.imjanghyeog.knowledgeos.admin.application.OwnerIdentityPolicy.OWNER_AUTHORITY;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oauth2Login;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.Set;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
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
class VisualExportIntegrationTests {
    @Container @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.4-alpine");

    @Autowired private MockMvc mvc;
    private final ObjectMapper mapper = new ObjectMapper();

    private OAuth2LoginRequestPostProcessor actor(String id) {
        return oauth2Login()
                .oauth2User(
                        new DefaultOAuth2User(
                                Set.of(new SimpleGrantedAuthority(OWNER_AUTHORITY)),
                                Map.of("id", id),
                                "id"));
    }

    @Test
    void savedRevisionExportIsPrivateDeterministicAndDoesNotPublish() throws Exception {
        var element =
                new java.util.HashMap<String, Object>(
                        Map.of(
                                "id",
                                "PRIVATE_ID",
                                "type",
                                "SHAPE",
                                "content",
                                "한글 & <unsafe>",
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
                                "hidden",
                                false));
        element.put("locked", false);
        var scene =
                Map.of(
                        "id",
                        "scene/with unsafe path?",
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
        String created =
                mvc.perform(
                                post("/api/workspace/visual-projects")
                                        .with(actor("123456"))
                                        .with(csrf())
                                        .contentType("application/json")
                                        .content(
                                                mapper.writeValueAsString(
                                                        Map.of(
                                                                "schemaVersion",
                                                                1,
                                                                "scenes",
                                                                List.of(scene)))))
                        .andExpect(status().isCreated())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        String id = mapper.readTree(created).get("id").asText();
        String path = "/api/workspace/visual-projects/" + id + "/revisions/1/scenes/0/export.svg";
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(get(path).with(actor("987654"))).andExpect(status().isNotFound());
        String svg =
                mvc.perform(get(path).with(actor("123456")))
                        .andExpect(status().isOk())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                        .andExpect(
                                header().string(
                                                "Content-Disposition",
                                                "inline; filename=\"visual-scene.svg\""))
                        .andExpect(
                                header().string(
                                                "Content-Security-Policy",
                                                "default-src 'none'; script-src 'none'; style-src 'none'; img-src 'none'; font-src 'none'; sandbox"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(svg)
                .contains("한글 &amp; &lt;unsafe&gt;")
                .doesNotContain("PRIVATE_ID", id, "scene/with", "123456");
        assertThat(
                        mvc.perform(get(path).with(actor("123456")))
                                .andReturn()
                                .getResponse()
                                .getContentAsString())
                .isEqualTo(svg);
        mvc.perform(get(path.replace("/scenes/0/", "/scenes/1/")).with(actor("123456")))
                .andExpect(status().isNotFound());
        mvc.perform(get(path.replace("/revisions/1/", "/revisions/999/")).with(actor("123456")))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/workspace/visual-projects/{id}", id).with(actor("123456")))
                .andExpect(jsonPath("$.visibility").value("PRIVATE"))
                .andExpect(jsonPath("$.currentRevisionNumber").value(1));
        String frame = path.replace("export.svg", "frame.svg?timeMillis=500");
        mvc.perform(get(frame)).andExpect(status().isUnauthorized());
        mvc.perform(get(frame).with(actor("987654"))).andExpect(status().isNotFound());
        mvc.perform(get(frame).with(actor("123456")))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"));
        for (String invalid : List.of("-1", "1001", "1.5", "NaN", "999999999999999999999")) {
            mvc.perform(
                            get(path.replace("export.svg", "frame.svg?timeMillis=" + invalid))
                                    .with(actor("123456")))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(get(path.replace("export.svg", "frame.svg")).with(actor("123456")))
                .andExpect(status().isBadRequest());
        String plan = path.replace("export.svg", "frame-plan");
        mvc.perform(get(plan)).andExpect(status().isUnauthorized());
        mvc.perform(get(plan).with(actor("987654"))).andExpect(status().isNotFound());
        mvc.perform(get(plan).with(actor("123456")))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.durationMillis").value(1000))
                .andExpect(jsonPath("$.rendererVersion").value("svg-motion-v12-frame1"))
                .andExpect(jsonPath("$.width").value(1080))
                .andExpect(jsonPath("$.height").value(1920));
        String contract =
                mvc.perform(get("/v3/api-docs"))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        var paths = mapper.readTree(contract).get("paths");
        String prefix =
                "/api/workspace/visual-projects/{id}/revisions/{revision}/scenes/{sceneIndex}/";
        assertThat(
                        paths.get(prefix + "frame.svg")
                                .get("get")
                                .get("security")
                                .get(0)
                                .has("ownerSession"))
                .isTrue();
        assertThat(
                        paths.get(prefix + "frame-plan")
                                .get("get")
                                .get("security")
                                .get(0)
                                .has("ownerSession"))
                .isTrue();
        var parameters = paths.get(prefix + "frame.svg").get("get").get("parameters");
        boolean requiredTime = false;
        for (var parameter : parameters) {
            if (parameter.get("name").asText().equals("timeMillis")) {
                requiredTime =
                        parameter.get("required").asBoolean()
                                && parameter.get("schema").get("type").asText().equals("integer");
            }
        }
        assertThat(requiredTime).isTrue();
        mvc.perform(get("/v3/api-docs"))
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/visual-projects/{id}/revisions/{revision}/scenes/{sceneIndex}/export.svg'].get.security[0].ownerSession")
                                .exists());
    }
}
