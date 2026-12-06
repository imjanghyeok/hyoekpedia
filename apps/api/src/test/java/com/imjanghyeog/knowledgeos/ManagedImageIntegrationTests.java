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
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import javax.imageio.ImageIO;
import org.springframework.mock.web.MockMultipartFile;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import java.util.Set;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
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
            "knowledge-os.identity.owner-password-hash=$2a$12$a8XEjZMky1WnEzUMGIInSeed0fiiG8nDQRyKSJIukYtJNHmlSZMFS"
        })
class ManagedImageIntegrationTests {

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
    void imagesFollowTheCurrentArticleSaveAndPublicVisibility() throws Exception {
        String document = create();
        String asset = upload(document);
        byte[] privateBytes =
                mockMvc.perform(get("/api/workspace/assets/" + asset).with(ownerLogin()))
                        .andExpect(status().isOk())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                        .andReturn()
                        .getResponse()
                        .getContentAsByteArray();
        assertThat(ImageIO.read(new java.io.ByteArrayInputStream(privateBytes)).getWidth())
                .isEqualTo(2);
        mockMvc.perform(get("/api/public/assets/" + asset)).andExpect(status().isNotFound());
        String body = "![diagram](asset:" + asset + ")";
        save(document, 1, body, "DRAFT");
        mockMvc.perform(delete("/api/workspace/assets/" + asset).with(ownerLogin()).with(csrf()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ASSET_IN_USE"));
        mockMvc.perform(
                        post("/api/workspace/markdown-preview")
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        objectMapper.writeValueAsString(
                                                Map.of("contentMarkdown", body))))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.renderedHtml")
                                .value(
                                        org.hamcrest.Matchers.containsString(
                                                "/api/workspace/assets/" + asset)));
        publish(document, 2, "PUBLIC");
        mockMvc.perform(get("/api/public/assets/" + asset))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"));
        mockMvc.perform(get("/api/public/documents/managed-images"))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.renderedHtml")
                                .value(
                                        org.hamcrest.Matchers.containsString(
                                                "/api/public/assets/" + asset)));
        save(document, 3, "Image removed from the article", "PUBLISHED");
        mockMvc.perform(get("/api/public/assets/" + asset)).andExpect(status().isNotFound());
        jdbcClient
                .sql(
                        """
                        INSERT INTO published_document_assets(document_id, asset_id)
                        VALUES (CAST(:document AS uuid), CAST(:asset AS uuid))
                        """)
                .param("document", document)
                .param("asset", asset)
                .update();
        mockMvc.perform(delete("/api/workspace/assets/" + asset).with(ownerLogin()).with(csrf()))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/workspace/assets/" + asset).with(ownerLogin()))
                .andExpect(status().isNotFound());
        assertThat(
                        jdbcClient
                                .sql("SELECT count(*) FROM published_document_assets")
                                .query(Integer.class)
                                .single())
                .isZero();
        mockMvc.perform(
                        put("/api/workspace/documents/" + document)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        objectMapper.writeValueAsString(
                                                Map.of(
                                                        "expectedRevisionNumber",
                                                        4,
                                                        "title",
                                                        "Images",
                                                        "contentMarkdown",
                                                        body,
                                                        "lifecycle",
                                                        "PUBLISHED",
                                                        "knowledgeMaturity",
                                                        "SEED"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("ASSET_REFERENCE_INVALID"));
    }

    @Test
    void codeLinksAndRemoteImagesDoNotGrantAccessAndCrossDocumentReferencesAreRejected()
            throws Exception {
        String document = create();
        String asset = upload(document);
        String body =
                "```md\n![code](asset:"
                        + asset
                        + ")\n```\n\n[link](asset:"
                        + asset
                        + ")\n\n![remote](https://example.com/pixel.png)";
        save(document, 1, body, "DRAFT");
        publish(document, 2, "PUBLIC");
        mockMvc.perform(get("/api/public/assets/" + asset)).andExpect(status().isNotFound());
        assertThat(
                        jdbcClient
                                .sql("SELECT count(*) FROM document_asset_references")
                                .query(Integer.class)
                                .single())
                .isZero();
        String other = create();
        mockMvc.perform(
                        put("/api/workspace/documents/" + other)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        objectMapper.writeValueAsString(
                                                Map.of(
                                                        "expectedRevisionNumber",
                                                        1,
                                                        "title",
                                                        "Other",
                                                        "contentMarkdown",
                                                        "![x](asset:" + asset + ")",
                                                        "lifecycle",
                                                        "DRAFT",
                                                        "knowledgeMaturity",
                                                        "SEED"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("ASSET_REFERENCE_INVALID"));
        save(document, 3, "![real](asset:" + asset + ")", "PUBLISHED");
        mockMvc.perform(get("/api/public/assets/" + asset)).andExpect(status().isOk());
        mockMvc.perform(
                        post("/api/workspace/documents/" + document + "/unpublish")
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content("{\"expectedRevisionNumber\":4}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/public/assets/" + asset)).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/public/documents"))
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void uploadRequiresOwnerAndCsrfAndRejectsSpoofedOrOversizedImages() throws Exception {
        String document = create();
        MockMultipartFile png = file();
        String path = "/api/workspace/documents/" + document + "/assets";
        mockMvc.perform(multipart(path).file(png)).andExpect(status().isUnauthorized());
        mockMvc.perform(multipart(path).file(png).with(nonOwnerLogin()).with(csrf()))
                .andExpect(status().isForbidden());
        mockMvc.perform(multipart(path).file(png).with(ownerLogin()))
                .andExpect(status().isForbidden());
        mockMvc.perform(
                        multipart(path)
                                .file(
                                        new MockMultipartFile(
                                                "file",
                                                "x.svg",
                                                "image/svg+xml",
                                                "<svg/>".getBytes()))
                                .with(ownerLogin())
                                .with(csrf()))
                .andExpect(status().isBadRequest());
        mockMvc.perform(
                        multipart(path)
                                .file(
                                        new MockMultipartFile(
                                                "file", "x.jpg", "image/jpeg", png.getBytes()))
                                .with(ownerLogin())
                                .with(csrf()))
                .andExpect(status().isBadRequest());
        mockMvc.perform(
                        multipart(path)
                                .file(
                                        new MockMultipartFile(
                                                "file", "x.png", "image/png", new byte[5242881]))
                                .with(ownerLogin())
                                .with(csrf()))
                .andExpect(status().isPayloadTooLarge());
        String asset = upload(document);
        mockMvc.perform(get("/api/workspace/assets/" + asset)).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/workspace/assets/" + asset).with(ownerLogin()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/documents/{documentId}/assets'].post.requestBody.content['multipart/form-data']")
                                .exists())
                .andExpect(jsonPath("$.paths['/api/public/assets/{assetId}'].get").exists())
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/documents/{documentId}/assets'].post.responses['413'].description")
                                .value("ASSET_LIMIT_EXCEEDED"))
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/workspace/assets/{assetId}'].delete.responses['409'].description")
                                .value("ASSET_IN_USE"))
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/public/assets/{assetId}'].get.responses['404'].description")
                                .value("ASSET_NOT_FOUND"))
                .andExpect(
                        jsonPath("$.paths['/api/public/assets/{assetId}'].get.security")
                                .doesNotExist())
                .andExpect(
                        jsonPath(
                                        "$.paths['/api/public/assets/{assetId}'].get.responses['404'].content['application/json'].schema['$ref']")
                                .exists());
        mockMvc.perform(multipart(path).with(ownerLogin()).with(csrf()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("ASSET_INVALID_REQUEST"));
        mockMvc.perform(get("/api/workspace/assets/not-a-uuid").with(ownerLogin()))
                .andExpect(status().isBadRequest())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.code").value("ASSET_INVALID_REQUEST"));
    }

    @Test
    void documentQuotaAndGenericPublicNotFoundDoNotLeakPrivateAssetState() throws Exception {
        String document = create();
        String asset = upload(document);
        String privateResponse =
                mockMvc.perform(
                                get("/api/public/assets/" + asset)
                                        .header("X-Correlation-ID", "asset-404"))
                        .andExpect(status().isNotFound())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        for (String missing :
                new String[] {java.util.UUID.randomUUID().toString(), "invalid-uuid"}) {
            assertThat(
                            mockMvc.perform(
                                            get("/api/public/assets/" + missing)
                                                    .header("X-Correlation-ID", "asset-404"))
                                    .andExpect(status().isNotFound())
                                    .andReturn()
                                    .getResponse()
                                    .getContentAsString())
                    .isEqualTo(privateResponse);
        }
        jdbcClient
                .sql(
                        """
                INSERT INTO document_assets(id,document_id,content_type,image_bytes,width,height)
                SELECT gen_random_uuid(),document_id,content_type,image_bytes,width,height
                FROM document_assets CROSS JOIN generate_series(1,49) WHERE id=:id
                """)
                .param("id", java.util.UUID.fromString(asset))
                .update();
        mockMvc.perform(
                        multipart("/api/workspace/documents/" + document + "/assets")
                                .file(file())
                                .with(ownerLogin())
                                .with(csrf()))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.code").value("ASSET_LIMIT_EXCEEDED"));
        mockMvc.perform(get("/api/workspace/documents/" + document + "/assets").with(ownerLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(50))
                .andExpect(jsonPath("$[0].imageBytes").doesNotExist());
    }

    @Test
    void racingSaveAndDeleteNeverCommitADanglingWorkingReference() throws Exception {
        String document = create();
        String asset = upload(document);
        var start = new java.util.concurrent.CountDownLatch(1);
        try (var executor = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var save =
                    executor.submit(
                            () -> {
                                start.await();
                                return mockMvc.perform(
                                                put("/api/workspace/documents/" + document)
                                                        .with(ownerLogin())
                                                        .with(csrf())
                                                        .contentType("application/json")
                                                        .content(
                                                                objectMapper.writeValueAsString(
                                                                        Map.of(
                                                                                "expectedRevisionNumber",
                                                                                1,
                                                                                "title",
                                                                                "Race",
                                                                                "contentMarkdown",
                                                                                "![x](asset:"
                                                                                        + asset
                                                                                        + ")",
                                                                                "lifecycle",
                                                                                "DRAFT",
                                                                                "knowledgeMaturity",
                                                                                "SEED"))))
                                        .andReturn()
                                        .getResponse()
                                        .getStatus();
                            });
            var deletion =
                    executor.submit(
                            () -> {
                                start.await();
                                return mockMvc.perform(
                                                delete("/api/workspace/assets/" + asset)
                                                        .with(ownerLogin())
                                                        .with(csrf()))
                                        .andReturn()
                                        .getResponse()
                                        .getStatus();
                            });
            start.countDown();
            var outcome =
                    java.util.List.of(
                            save.get(15, java.util.concurrent.TimeUnit.SECONDS),
                            deletion.get(15, java.util.concurrent.TimeUnit.SECONDS));
            assertThat(outcome).isIn(java.util.List.of(200, 409), java.util.List.of(400, 204));
        }
        assertThat(
                        jdbcClient
                                .sql(
                                        """
                SELECT count(*) FROM document_asset_references r LEFT JOIN document_assets a ON a.id=r.asset_id
                WHERE a.id IS NULL
                """)
                                .query(Integer.class)
                                .single())
                .isZero();
    }

    @Test
    void racingPublicationAndDeleteKeepsPublishedAssetIntact() throws Exception {
        String document = create();
        String asset = upload(document);
        save(document, 1, "![diagram](asset:" + asset + ")", "DRAFT");
        var start = new java.util.concurrent.CountDownLatch(1);
        try (var executor = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var publication =
                    executor.submit(
                            () -> {
                                start.await();
                                publish(document, 2, "PUBLIC");
                                return true;
                            });
            var deletion =
                    executor.submit(
                            () -> {
                                start.await();
                                return mockMvc.perform(
                                                delete("/api/workspace/assets/" + asset)
                                                        .with(ownerLogin())
                                                        .with(csrf()))
                                        .andReturn()
                                        .getResponse()
                                        .getStatus();
                            });
            start.countDown();
            assertThat(publication.get(15, java.util.concurrent.TimeUnit.SECONDS)).isTrue();
            assertThat(deletion.get(15, java.util.concurrent.TimeUnit.SECONDS)).isEqualTo(409);
        }
        mockMvc.perform(get("/api/public/assets/" + asset)).andExpect(status().isOk());
        assertThat(
                        jdbcClient
                                .sql("SELECT count(*) FROM document_asset_references")
                                .query(Integer.class)
                                .single())
                .isEqualTo(1);
    }

    private String create() throws Exception {
        var result =
                mockMvc.perform(
                                post("/api/workspace/documents")
                                        .with(ownerLogin())
                                        .with(csrf())
                                        .contentType("application/json")
                                        .content(
                                                "{\"type\":\"KNOWLEDGE\",\"title\":\"Images\",\"contentMarkdown\":\"Initial\",\"knowledgeMaturity\":\"SEED\"}"))
                        .andExpect(status().isCreated())
                        .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText();
    }

    private String upload(String document) throws Exception {
        var result =
                mockMvc.perform(
                                multipart("/api/workspace/documents/" + document + "/assets")
                                        .file(file())
                                        .with(ownerLogin())
                                        .with(csrf()))
                        .andExpect(status().isCreated())
                        .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText();
    }

    private MockMultipartFile file() throws Exception {
        var output = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(2, 2, BufferedImage.TYPE_INT_RGB), "png", output);
        return new MockMultipartFile("file", "diagram.png", "image/png", output.toByteArray());
    }

    private void save(String id, int revision, String body, String lifecycle) throws Exception {
        mockMvc.perform(
                        put("/api/workspace/documents/" + id)
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        objectMapper.writeValueAsString(
                                                Map.of(
                                                        "expectedRevisionNumber",
                                                        revision,
                                                        "title",
                                                        "Images",
                                                        "contentMarkdown",
                                                        body,
                                                        "lifecycle",
                                                        lifecycle,
                                                        "knowledgeMaturity",
                                                        "SEED"))))
                .andExpect(status().isOk());
    }

    private void publish(String id, int revision, String visibility) throws Exception {
        mockMvc.perform(
                        post("/api/workspace/documents/" + id + "/publish")
                                .with(ownerLogin())
                                .with(csrf())
                                .contentType("application/json")
                                .content(
                                        objectMapper.writeValueAsString(
                                                Map.of(
                                                        "expectedRevisionNumber",
                                                        revision,
                                                        "slug",
                                                        "managed-images",
                                                        "visibility",
                                                        "PUBLIC"))))
                .andExpect(status().isOk());
        if ("UNLISTED".equals(visibility)) {
            LegacyPublicationFixtures.markDocumentUnlisted(jdbcClient, id);
        }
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
