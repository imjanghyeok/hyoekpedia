package com.imjanghyeog.knowledgeos.visual.persistence;

import com.imjanghyeog.knowledgeos.visual.domain.VisualPublicationFailure;

import java.time.Instant;
import java.util.UUID;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.imjanghyeog.knowledgeos.visual.application.VisualPublicationModels.SafePayload;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class VisualPublicationStore {
    private final JdbcClient jdbc;
    private final ObjectMapper json = new ObjectMapper();

    public VisualPublicationStore(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public int ownedRevision(String owner, UUID id, boolean lock) {
        return jdbc.sql(
                        "SELECT current_revision_number FROM visual_explanation_projects WHERE id=:id AND owner_provider_id=:owner"
                                + (lock ? " FOR UPDATE" : ""))
                .param("id", id)
                .param("owner", owner)
                .query(Integer.class)
                .optional()
                .orElseThrow(VisualPublicationFailure::missing);
    }

    public SafePayload decode(String value) {
        try {
            return json.readValue(value, SafePayload.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Invalid persisted safe visual payload");
        }
    }

    public String encode(SafePayload payload) {
        try {
            String encoded = json.writeValueAsString(payload);
            if (encoded.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 2900000) {
                throw VisualPublicationFailure.invalid();
            }
            return encoded;
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Cannot encode safe visual payload");
        }
    }

    public record SnapshotRow(
            UUID id,
            UUID projectId,
            String slug,
            String visibility,
            String rendererVersion,
            String safePayload,
            Instant publishedAt,
            Instant updatedAt,
            Instant revokedAt) {}
}
