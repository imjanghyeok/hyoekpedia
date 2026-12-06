package com.imjanghyeog.knowledgeos.visual.web;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.imjanghyeog.knowledgeos.visual.application.VisualProjectPage;
import com.imjanghyeog.knowledgeos.visual.application.VisualProjectSummary;
import com.imjanghyeog.knowledgeos.visual.application.VisualProjectView;
import com.imjanghyeog.knowledgeos.visual.domain.VisualAnimation;
import com.imjanghyeog.knowledgeos.visual.domain.VisualGraphic;
import com.imjanghyeog.knowledgeos.visual.domain.VisualGroup;
import com.imjanghyeog.knowledgeos.visual.domain.VisualChart;
import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import com.imjanghyeog.knowledgeos.visual.domain.VisualEffect;
import com.imjanghyeog.knowledgeos.visual.domain.VisualAnimationProperty;
import com.imjanghyeog.knowledgeos.visual.domain.VisualAnimationTargetType;
import com.imjanghyeog.knowledgeos.visual.domain.VisualConnection;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElement;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElementType;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectLifecycle;
import com.imjanghyeog.knowledgeos.visual.domain.VisualProjectVisibility;
import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;

public final class VisualProjectApiModels {

    private VisualProjectApiModels() {}

    @Schema(
            name = "CreateVisualProjectRequest",
            description =
                    "Private visual project payload. Identity and visibility are server-owned.")
    public record CreateRequest(
            @Schema(minimum = "1", maximum = "1", requiredMode = Schema.RequiredMode.REQUIRED)
                    int schemaVersion,
            @ArraySchema(
                            minItems = 1,
                            arraySchema = @Schema(requiredMode = Schema.RequiredMode.REQUIRED))
                    List<ScenePayload> scenes) {}

    @Schema(
            name = "UpdateVisualProjectRequest",
            description = "Full replacement payload guarded by the expected canonical revision.")
    public record UpdateRequest(
            @Schema(minimum = "1", requiredMode = Schema.RequiredMode.REQUIRED)
                    int expectedRevisionNumber,
            @Schema(minimum = "1", maximum = "1", requiredMode = Schema.RequiredMode.REQUIRED)
                    int schemaVersion,
            @ArraySchema(
                            minItems = 1,
                            arraySchema = @Schema(requiredMode = Schema.RequiredMode.REQUIRED))
                    List<ScenePayload> scenes,
            @Schema(maxLength = 500, nullable = true) String changeReason) {}

    @Schema(name = "VisualScenePayload")
    public record ScenePayload(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String id,
            @Schema(minimum = "1080", maximum = "1080") int width,
            @Schema(minimum = "1920", maximum = "1920") int height,
            @Schema(minimum = "1") long durationMillis,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<ElementPayload> elements,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED)
                    List<ConnectionPayload> connections,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<AnimationPayload> animations,
            @io.swagger.v3.oas.annotations.media.ArraySchema(maxItems = 20)
                    List<VisualGraphic> graphics,
            @ArraySchema(maxItems = 20) List<VisualGroup> groups,
            @ArraySchema(maxItems = 6) List<VisualChart> charts,
            @ArraySchema(maxItems = 2) List<VisualSimulation> simulations,
            @ArraySchema(maxItems = 6) List<VisualEffect> effects,
            VisualScene.PlaybackDrive playbackDrive) {

        VisualScene toDomain() {
            return new VisualScene(
                    id,
                    width,
                    height,
                    durationMillis,
                    elements == null
                            ? null
                            : elements.stream().map(ElementPayload::toDomain).toList(),
                    connections == null
                            ? null
                            : connections.stream().map(ConnectionPayload::toDomain).toList(),
                    animations == null
                            ? null
                            : animations.stream().map(AnimationPayload::toDomain).toList(),
                    graphics,
                    groups,
                    charts,
                    simulations,
                    effects,
                    playbackDrive);
        }

        static ScenePayload from(VisualScene scene) {
            return new ScenePayload(
                    scene.id(),
                    scene.width(),
                    scene.height(),
                    scene.durationMillis(),
                    scene.elements().stream().map(ElementPayload::from).toList(),
                    scene.connections().stream().map(ConnectionPayload::from).toList(),
                    scene.animations().stream().map(AnimationPayload::from).toList(),
                    scene.graphics(),
                    scene.groups(),
                    scene.charts(),
                    scene.simulations(),
                    scene.effects(),
                    scene.playbackDrive());
        }
    }

    @Schema(name = "VisualElementPayload")
    public record ElementPayload(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String id,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) VisualElementType type,
            @Schema(nullable = true) String content,
            int x,
            int y,
            int width,
            int height,
            int layer,
            boolean locked,
            boolean hidden,
            @Schema(maxLength = 500, nullable = true) String explanation) {

        VisualElement toDomain() {
            return new VisualElement(
                    id, type, content, x, y, width, height, layer, locked, hidden, explanation);
        }

        static ElementPayload from(VisualElement element) {
            return new ElementPayload(
                    element.id(),
                    element.type(),
                    element.content(),
                    element.x(),
                    element.y(),
                    element.width(),
                    element.height(),
                    element.layer(),
                    element.locked(),
                    element.hidden(),
                    element.explanation());
        }
    }

    @Schema(name = "VisualConnectionPayload")
    public record ConnectionPayload(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String id,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String fromElementId,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String toElementId,
            @Schema(maxLength = 80, nullable = true) String label) {

        VisualConnection toDomain() {
            return new VisualConnection(id, fromElementId, toElementId, label);
        }

        static ConnectionPayload from(VisualConnection connection) {
            return new ConnectionPayload(
                    connection.id(),
                    connection.fromElementId(),
                    connection.toElementId(),
                    connection.label());
        }
    }

    @Schema(name = "VisualAnimationPayload")
    public record AnimationPayload(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String id,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED)
                    VisualAnimationTargetType targetType,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String targetId,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) VisualAnimationProperty property,
            long startMillis,
            long durationMillis,
            @Schema(
                            allowableValues = {"LINEAR", "EASE_IN_OUT"},
                            defaultValue = "LINEAR")
                    String easing,
            @Schema(
                            allowableValues = {"FORWARD", "REVERSE"},
                            defaultValue = "FORWARD")
                    String direction,
            @Schema(minimum = "1", maximum = "10", defaultValue = "1") Integer repeatCount,
            @Schema(
                            allowableValues = {"CYAN", "GOLD", "PURPLE", "GREEN"},
                            defaultValue = "CYAN")
                    String color,
            @Schema(minimum = "6", maximum = "24", defaultValue = "12") Integer size,
            @Schema(minimum = "0", maximum = "1", defaultValue = "0") Integer motionVersion) {

        VisualAnimation toDomain() {
            return new VisualAnimation(
                    id,
                    targetType,
                    targetId,
                    property,
                    startMillis,
                    durationMillis,
                    easing,
                    direction,
                    repeatCount,
                    color,
                    size,
                    motionVersion);
        }

        static AnimationPayload from(VisualAnimation animation) {
            return new AnimationPayload(
                    animation.id(),
                    animation.targetType(),
                    animation.targetId(),
                    animation.property(),
                    animation.startMillis(),
                    animation.durationMillis(),
                    animation.easing(),
                    animation.direction(),
                    animation.repeatCount(),
                    animation.color(),
                    animation.size(),
                    animation.motionVersion());
        }
    }

    @Schema(name = "WorkspaceVisualProject")
    public record ProjectResponse(
            UUID id,
            int schemaVersion,
            VisualProjectLifecycle lifecycle,
            VisualProjectVisibility visibility,
            int currentRevisionNumber,
            Instant createdAt,
            Instant updatedAt,
            List<ScenePayload> scenes) {

        static ProjectResponse from(VisualProjectView project) {
            return new ProjectResponse(
                    project.id(),
                    project.schemaVersion(),
                    project.lifecycle(),
                    project.visibility(),
                    project.currentRevisionNumber(),
                    project.createdAt(),
                    project.updatedAt(),
                    project.project().scenes().stream().map(ScenePayload::from).toList());
        }
    }

    @Schema(
            name = "WorkspaceVisualProjectSummary",
            description = "Private owner list item without scene payload or revision history")
    public record SummaryResponse(
            UUID id,
            int schemaVersion,
            VisualProjectLifecycle lifecycle,
            VisualProjectVisibility visibility,
            int currentRevisionNumber,
            Instant createdAt,
            Instant updatedAt) {

        static SummaryResponse from(VisualProjectSummary project) {
            return new SummaryResponse(
                    project.id(),
                    project.schemaVersion(),
                    project.lifecycle(),
                    project.visibility(),
                    project.currentRevisionNumber(),
                    project.createdAt(),
                    project.updatedAt());
        }
    }

    @Schema(name = "WorkspaceVisualProjectPage")
    public record PageResponse(
            List<SummaryResponse> items, int page, int size, long totalElements, int totalPages) {

        static PageResponse from(VisualProjectPage<VisualProjectSummary> result) {
            return new PageResponse(
                    result.items().stream().map(SummaryResponse::from).toList(),
                    result.page(),
                    result.size(),
                    result.totalElements(),
                    result.totalPages());
        }
    }

    @Schema(name = "VisualProjectError")
    public record ErrorResponse(String code, String correlationId) {}
}
