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
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "visual_explanation_project_revisions")
public class VisualProjectRevisionEntity {

    @Id private UUID id;

    @Column(name = "project_id", nullable = false)
    private UUID projectId;

    @Column(name = "revision_number", nullable = false)
    private int revisionNumber;

    @Column(name = "schema_version", nullable = false)
    private int schemaVersion;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "project_json", nullable = false, columnDefinition = "jsonb")
    private JsonNode projectJson;

    @Enumerated(EnumType.STRING)
    @Column(name = "lifecycle_snapshot", nullable = false, length = 20)
    private VisualProjectLifecycle lifecycleSnapshot;

    @Enumerated(EnumType.STRING)
    @Column(name = "visibility_snapshot", nullable = false, length = 20)
    private VisualProjectVisibility visibilitySnapshot;

    @Column(name = "change_reason", length = 500)
    private String changeReason;

    @Column(name = "created_by", nullable = false, length = 32)
    private String createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected VisualProjectRevisionEntity() {}

    public static VisualProjectRevisionEntity create(
            VisualExplanationProject project,
            JsonNode projectJson,
            int revisionNumber,
            VisualProjectLifecycle lifecycle,
            VisualProjectVisibility visibility,
            String changeReason,
            String actorId,
            Instant now) {
        VisualProjectRevisionEntity revision = new VisualProjectRevisionEntity();
        revision.id = UUID.randomUUID();
        revision.projectId = project.id();
        revision.revisionNumber = revisionNumber;
        revision.schemaVersion = project.schemaVersion();
        revision.projectJson = projectJson.deepCopy();
        revision.lifecycleSnapshot = lifecycle;
        revision.visibilitySnapshot = visibility;
        revision.changeReason = changeReason;
        revision.createdBy = actorId;
        revision.createdAt = now;
        return revision;
    }

    public UUID getProjectId() {
        return projectId;
    }

    public int getRevisionNumber() {
        return revisionNumber;
    }

    public int getSchemaVersion() {
        return schemaVersion;
    }

    public JsonNode getProjectJson() {
        return projectJson.deepCopy();
    }

    public VisualProjectLifecycle getLifecycleSnapshot() {
        return lifecycleSnapshot;
    }

    public VisualProjectVisibility getVisibilitySnapshot() {
        return visibilitySnapshot;
    }

    public String getChangeReason() {
        return changeReason;
    }

    public String getCreatedBy() {
        return createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
