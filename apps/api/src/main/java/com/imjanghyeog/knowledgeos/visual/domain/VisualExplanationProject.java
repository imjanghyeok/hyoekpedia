package com.imjanghyeog.knowledgeos.visual.domain;

import static com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode.DANGLING_REFERENCE;
import static com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode.DUPLICATE_IDENTIFIER;
import static com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode.INVALID_DIMENSIONS;
import static com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode.INVALID_IDENTIFIER;
import static com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode.INVALID_STRUCTURE;
import static com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode.INVALID_TIMING;
import static com.imjanghyeog.knowledgeos.visual.domain.VisualExplanationErrorCode.UNSUPPORTED_SCHEMA_VERSION;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public record VisualExplanationProject(int schemaVersion, UUID id, List<VisualScene> scenes) {

    public static final int CURRENT_SCHEMA_VERSION = 1;
    public static final int SCENE_WIDTH = 1080;
    public static final int SCENE_HEIGHT = 1920;

    public VisualExplanationProject {
        if (schemaVersion != CURRENT_SCHEMA_VERSION) {
            throw failure(
                    UNSUPPORTED_SCHEMA_VERSION, "Visual project schema version is not supported");
        }
        if (id == null) {
            throw failure(INVALID_IDENTIFIER, "Project id is required");
        }
        if (scenes == null
                || scenes.isEmpty()
                || scenes.stream().anyMatch(scene -> scene == null)) {
            throw failure(INVALID_STRUCTURE, "A visual project requires at least one scene");
        }
        scenes = List.copyOf(scenes);
        validateScenes(scenes);
    }

    private static void validateScenes(List<VisualScene> scenes) {
        Set<String> projectIdentifiers = new HashSet<>();
        for (VisualScene scene : scenes) {
            requireUniqueIdentifier(scene.id(), projectIdentifiers, "scene");
            validateScene(scene, projectIdentifiers);
        }
    }

    private static void validateScene(VisualScene scene, Set<String> projectIdentifiers) {
        if (scene.width() != SCENE_WIDTH || scene.height() != SCENE_HEIGHT) {
            throw failure(INVALID_DIMENSIONS, "Scene dimensions must be 1080 by 1920");
        }
        if (scene.durationMillis() <= 0) {
            throw failure(INVALID_TIMING, "Scene duration must be positive");
        }

        if (scene.graphics().size() > 20
                || !scene.graphics().isEmpty() && scene.durationMillis() > 60000) {
            throw failure(INVALID_STRUCTURE, "Explanation graphics require a bounded scene");
        }
        for (var graphic : scene.graphics()) {
            requireUniqueIdentifier(graphic.id(), projectIdentifiers, "graphic");
            if (graphic.keyframes().getLast().timeMillis() > scene.durationMillis()) {
                throw failure(INVALID_TIMING, "Graphic keyframes must fit inside their scene");
            }
        }
        if (scene.effects().size() > 6
                || !scene.effects().isEmpty() && scene.durationMillis() > 60000
                || scene.playbackDrive() == VisualScene.PlaybackDrive.SCROLL
                        && scene.durationMillis() > 60000) {
            throw failure(INVALID_STRUCTURE, "Effects require a bounded scene");
        }
        for (var effect : scene.effects()) {
            requireUniqueIdentifier(effect.id(), projectIdentifiers, "effect");
            if (effect.keyframes().getLast().timeMillis() > scene.durationMillis()) {
                throw failure(INVALID_TIMING, "Effect keyframes must fit the scene");
            }
        }
        if (scene.simulations().size() > 2) {
            throw failure(INVALID_STRUCTURE, "Scene simulation count exceeds limit");
        }
        for (var simulation : scene.simulations()) {
            requireUniqueIdentifier(simulation.id(), projectIdentifiers, "simulation");
        }
        if (scene.charts().size() > 6) {
            throw failure(INVALID_STRUCTURE, "Scene chart count exceeds limit");
        }
        for (var chart : scene.charts()) {
            requireUniqueIdentifier(chart.id(), projectIdentifiers, "chart");
        }
        Set<String> elementIdentifiers = new HashSet<>();
        for (VisualElement element : scene.elements()) {
            requireUniqueIdentifier(element.id(), projectIdentifiers, "element");
            elementIdentifiers.add(element.id());
            validateElement(element, scene);
        }

        if (scene.groups().size() > 20) {
            throw failure(INVALID_STRUCTURE, "Scene group count exceeds its limit");
        }
        Set<String> groupedMembers = new HashSet<>();
        for (VisualGroup group : scene.groups()) {
            requireUniqueIdentifier(group.id(), projectIdentifiers, "group");
            for (String member : group.elementIds()) {
                if (!elementIdentifiers.contains(member)) {
                    throw failure(
                            DANGLING_REFERENCE, "Group references an element outside its scene");
                }
                if (!groupedMembers.add(member)) {
                    throw failure(INVALID_STRUCTURE, "An element belongs to only one flat group");
                }
            }
        }

        Set<String> connectionIdentifiers = new HashSet<>();
        for (VisualConnection connection : scene.connections()) {
            requireUniqueIdentifier(connection.id(), projectIdentifiers, "connection");
            connectionIdentifiers.add(connection.id());
            requireIdentifier(connection.fromElementId(), "connection source");
            requireIdentifier(connection.toElementId(), "connection target");
            if (!elementIdentifiers.contains(connection.fromElementId())
                    || !elementIdentifiers.contains(connection.toElementId())) {
                throw failure(
                        DANGLING_REFERENCE, "Connection references an element outside its scene");
            }
        }

        if (scene.animations().stream().filter(VisualAnimation::playable).count() > 100
                || scene.animations().stream().anyMatch(VisualAnimation::playable)
                        && scene.durationMillis() > 60000) {
            throw failure(INVALID_TIMING, "Motion scenes require a bounded timeline");
        }
        for (VisualAnimation animation : scene.animations()) {
            requireUniqueIdentifier(animation.id(), projectIdentifiers, "animation");
            validateAnimation(
                    animation, scene.durationMillis(), elementIdentifiers, connectionIdentifiers);
        }
    }

    private static void validateElement(VisualElement element, VisualScene scene) {
        if (element.type() == null) {
            throw failure(INVALID_STRUCTURE, "Element type is required");
        }
        if (element.layer() < 0) {
            throw failure(INVALID_STRUCTURE, "Element layer cannot be negative");
        }
        long right = (long) element.x() + element.width();
        long bottom = (long) element.y() + element.height();
        if (element.x() < 0
                || element.y() < 0
                || element.width() <= 0
                || element.height() <= 0
                || right > scene.width()
                || bottom > scene.height()) {
            throw failure(INVALID_DIMENSIONS, "Element bounds must fit inside its scene");
        }
        if ((element.type() == VisualElementType.TEXT
                        || element.type() == VisualElementType.HEADLINE
                        || element.type() == VisualElementType.ANNOTATION
                        || element.type() == VisualElementType.SEMANTIC_NODE
                        || element.type() == VisualElementType.CIRCLE
                        || element.type() == VisualElementType.DECISION
                        || element.type().isTechnicalSymbol())
                && (element.content() == null || element.content().isBlank())) {
            throw failure(INVALID_STRUCTURE, "Text and semantic nodes require content");
        }
    }

    private static void validateAnimation(
            VisualAnimation animation,
            long sceneDurationMillis,
            Set<String> elementIdentifiers,
            Set<String> connectionIdentifiers) {
        if (animation.targetType() == null || animation.property() == null) {
            throw failure(INVALID_STRUCTURE, "Animation target type and property are required");
        }
        if (animation.playable()
                && (animation.property() == VisualAnimationProperty.CONNECTION_PROGRESS
                                && animation.targetType() != VisualAnimationTargetType.CONNECTION
                        || animation.property() == VisualAnimationProperty.HIGHLIGHT
                                && animation.targetType() != VisualAnimationTargetType.ELEMENT)) {
            throw failure(INVALID_STRUCTURE, "Motion property does not match target type");
        }
        requireIdentifier(animation.targetId(), "animation target");
        Set<String> validTargets =
                animation.targetType() == VisualAnimationTargetType.ELEMENT
                        ? elementIdentifiers
                        : connectionIdentifiers;
        if (!validTargets.contains(animation.targetId())) {
            throw failure(DANGLING_REFERENCE, "Animation target does not exist in its scene");
        }
        if (animation.playable() && animation.durationMillis() < 500
                || animation.startMillis() < 0
                || animation.durationMillis() <= 0
                || animation.startMillis() >= sceneDurationMillis
                || animation.durationMillis()
                        > (sceneDurationMillis - animation.startMillis())
                                / animation.repeatCount()) {
            throw failure(INVALID_TIMING, "Animation timing must fit inside its scene");
        }
    }

    private static void requireUniqueIdentifier(
            String id, Set<String> identifiers, String subject) {
        requireIdentifier(id, subject);
        if (!identifiers.add(id)) {
            throw failure(DUPLICATE_IDENTIFIER, "Visual project identifiers must be unique");
        }
    }

    private static void requireIdentifier(String id, String subject) {
        if (id == null || id.isBlank()) {
            throw failure(INVALID_IDENTIFIER, subject + " id is required");
        }
    }

    private static VisualExplanationException failure(
            VisualExplanationErrorCode code, String message) {
        return new VisualExplanationException(code, message);
    }
}
