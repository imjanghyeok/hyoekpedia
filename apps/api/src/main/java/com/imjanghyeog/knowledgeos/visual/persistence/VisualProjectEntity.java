package com.imjanghyeog.knowledgeos.visual.persistence;

import java.time.Instant;
import java.util.UUID;

import com.fasterxml.jackson.databind.JsonNode;
import com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationProject;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectLifecycle;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectVisibility;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "visual_explanation_projects")
public class VisualProjectEntity {

    @Id private UUID id;

    @Column(name = "owner_provider_id", nullable = false, length = 32)
    private String ownerProviderId;

    @Column(name = "schema_version", nullable = false)
    private int schemaVersion;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "project_json", nullable = false, columnDefinition = "jsonb")
    private JsonNode projectJson;

    @Enumerated(EnumType.STRING)
    @Column(name = "lifecycle_status", nullable = false, length = 20)
    private VisualProjectLifecycle lifecycle;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private VisualProjectVisibility visibility;

    @Column(name = "current_revision_number", nullable = false)
    private int currentRevisionNumber;

    @Version
    @Column(name = "entity_version", nullable = false)
    private long entityVersion;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected VisualProjectEntity() {}

    public static VisualProjectEntity create(
            String ownerProviderId,
            VisualExplanationProject project,
            JsonNode projectJson,
            Instant now) {
        VisualProjectEntity entity = new VisualProjectEntity();
        entity.id = project.id();
        entity.ownerProviderId = ownerProviderId;
        entity.schemaVersion = project.schemaVersion();
        entity.projectJson = projectJson.deepCopy();
        entity.lifecycle = VisualProjectLifecycle.DRAFT;
        entity.visibility = VisualProjectVisibility.PRIVATE;
        entity.currentRevisionNumber = 1;
        entity.createdAt = now;
        entity.updatedAt = now;
        return entity;
    }

    public UUID getId() {
        return id;
    }

    public String getOwnerProviderId() {
        return ownerProviderId;
    }

    public int getSchemaVersion() {
        return schemaVersion;
    }

    public JsonNode getProjectJson() {
        return projectJson.deepCopy();
    }

    public VisualProjectLifecycle getLifecycle() {
        return lifecycle;
    }

    public VisualProjectVisibility getVisibility() {
        return visibility;
    }

    public int getCurrentRevisionNumber() {
        return currentRevisionNumber;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
