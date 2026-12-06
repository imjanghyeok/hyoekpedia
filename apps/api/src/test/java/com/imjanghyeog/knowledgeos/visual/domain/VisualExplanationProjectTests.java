package com.imjanghyeog.knowledgeos.visual.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

class VisualExplanationProjectTests {

    @Test
    void acceptsVersionedTypedProjectGraphAndMakesListsImmutable() {
        List<VisualElement> elements = new ArrayList<>(validElements());
        VisualScene scene =
                new VisualScene(
                        "scene-1",
                        1080,
                        1920,
                        5_000,
                        elements,
                        validConnections(),
                        validAnimations());
        VisualExplanationProject project =
                new VisualExplanationProject(
                        VisualExplanationProject.CURRENT_SCHEMA_VERSION,
                        UUID.randomUUID(),
                        List.of(scene));

        elements.clear();

        assertThat(project.schemaVersion()).isEqualTo(1);
        assertThat(project.scenes()).hasSize(1);
        assertThat(project.scenes().getFirst().elements()).hasSize(2);
        assertThatThrownBy(() -> project.scenes().add(scene))
                .isInstanceOf(UnsupportedOperationException.class);
    }

    @Test
    void acceptsElementAndAnimationAtExactSceneBoundaries() {
        VisualElement edgeElement =
                new VisualElement(
                        "node-1",
                        VisualElementType.SHAPE,
                        null,
                        980,
                        1820,
                        100,
                        100,
                        0,
                        true,
                        true);
        VisualAnimation endingAtBoundary =
                new VisualAnimation(
                        "animation-1",
                        VisualAnimationTargetType.ELEMENT,
                        "node-1",
                        VisualAnimationProperty.OPACITY,
                        4_000,
                        1_000);

        VisualExplanationProject project =
                projectWith(
                        new VisualScene(
                                "scene-1",
                                1080,
                                1920,
                                5_000,
                                List.of(edgeElement),
                                List.of(),
                                List.of(endingAtBoundary)));

        assertThat(project.scenes().getFirst().elements().getFirst()).isEqualTo(edgeElement);
        assertThat(project.scenes().getFirst().animations().getFirst()).isEqualTo(endingAtBoundary);
    }

    @Test
    void rejectsUnsupportedSchemaVersionWithStableCode() {
        assertFailure(
                () -> new VisualExplanationProject(2, UUID.randomUUID(), List.of(validScene())),
                VisualExplanationErrorCode.UNSUPPORTED_SCHEMA_VERSION);
    }

    @Test
    void rejectsMissingAndDuplicateIdentifiersDeterministically() {
        VisualElement missingId =
                new VisualElement(
                        " ", VisualElementType.SHAPE, null, 10, 10, 100, 100, 0, false, false);
        assertFailure(
                () ->
                        projectWith(
                                new VisualScene(
                                        "scene-1",
                                        1080,
                                        1920,
                                        5_000,
                                        List.of(missingId),
                                        List.of(),
                                        List.of())),
                VisualExplanationErrorCode.INVALID_IDENTIFIER);

        VisualConnection duplicateId = new VisualConnection("node-1", "node-1", "node-2");
        assertFailure(
                () ->
                        projectWith(
                                new VisualScene(
                                        "scene-1",
                                        1080,
                                        1920,
                                        5_000,
                                        validElements(),
                                        List.of(duplicateId),
                                        List.of())),
                VisualExplanationErrorCode.DUPLICATE_IDENTIFIER);
    }

    @Test
    void rejectsDanglingConnectionAndAnimationTargets() {
        VisualConnection dangling = new VisualConnection("connection-1", "node-1", "missing");
        assertFailure(
                () ->
                        projectWith(
                                new VisualScene(
                                        "scene-1",
                                        1080,
                                        1920,
                                        5_000,
                                        validElements(),
                                        List.of(dangling),
                                        List.of())),
                VisualExplanationErrorCode.DANGLING_REFERENCE);

        VisualAnimation danglingAnimation =
                new VisualAnimation(
                        "animation-1",
                        VisualAnimationTargetType.CONNECTION,
                        "missing",
                        VisualAnimationProperty.CONNECTION_PROGRESS,
                        0,
                        1_000);
        assertFailure(
                () ->
                        projectWith(
                                new VisualScene(
                                        "scene-1",
                                        1080,
                                        1920,
                                        5_000,
                                        validElements(),
                                        validConnections(),
                                        List.of(danglingAnimation))),
                VisualExplanationErrorCode.DANGLING_REFERENCE);
    }

    @Test
    void requiresFixedSceneSizeAndElementsInsideTheCanvas() {
        assertFailure(
                () ->
                        projectWith(
                                new VisualScene(
                                        "scene-1",
                                        1920,
                                        1080,
                                        5_000,
                                        validElements(),
                                        validConnections(),
                                        validAnimations())),
                VisualExplanationErrorCode.INVALID_DIMENSIONS);

        VisualElement outside =
                new VisualElement(
                        "node-1",
                        VisualElementType.SHAPE,
                        null,
                        1_000,
                        100,
                        100,
                        100,
                        0,
                        false,
                        false);
        assertFailure(
                () ->
                        projectWith(
                                new VisualScene(
                                        "scene-1",
                                        1080,
                                        1920,
                                        5_000,
                                        List.of(outside),
                                        List.of(),
                                        List.of())),
                VisualExplanationErrorCode.INVALID_DIMENSIONS);
    }

    @Test
    void requiresPositiveSceneAndBoundedAnimationTiming() {
        assertFailure(
                () ->
                        projectWith(
                                new VisualScene(
                                        "scene-1",
                                        1080,
                                        1920,
                                        0,
                                        validElements(),
                                        validConnections(),
                                        validAnimations())),
                VisualExplanationErrorCode.INVALID_TIMING);

        VisualAnimation overrun =
                new VisualAnimation(
                        "animation-1",
                        VisualAnimationTargetType.ELEMENT,
                        "node-1",
                        VisualAnimationProperty.OPACITY,
                        4_500,
                        501);
        assertFailure(
                () ->
                        projectWith(
                                new VisualScene(
                                        "scene-1",
                                        1080,
                                        1920,
                                        5_000,
                                        validElements(),
                                        validConnections(),
                                        List.of(overrun))),
                VisualExplanationErrorCode.INVALID_TIMING);
    }

    @Test
    void requiresTypedElementsAndAnimationProperties() {
        VisualElement untyped =
                new VisualElement("node-1", null, "Browser", 80, 230, 220, 116, 1, false, false);
        assertFailure(
                () ->
                        projectWith(
                                new VisualScene(
                                        "scene-1",
                                        1080,
                                        1920,
                                        5_000,
                                        List.of(untyped),
                                        List.of(),
                                        List.of())),
                VisualExplanationErrorCode.INVALID_STRUCTURE);

        VisualAnimation untypedAnimation =
                new VisualAnimation(
                        "animation-1", VisualAnimationTargetType.ELEMENT, "node-1", null, 0, 1_000);
        assertFailure(
                () ->
                        projectWith(
                                new VisualScene(
                                        "scene-1",
                                        1080,
                                        1920,
                                        5_000,
                                        validElements(),
                                        validConnections(),
                                        List.of(untypedAnimation))),
                VisualExplanationErrorCode.INVALID_STRUCTURE);
    }

    private static VisualExplanationProject projectWith(VisualScene scene) {
        return new VisualExplanationProject(1, UUID.randomUUID(), List.of(scene));
    }

    private static VisualScene validScene() {
        return new VisualScene(
                "scene-1",
                1080,
                1920,
                5_000,
                validElements(),
                validConnections(),
                validAnimations());
    }

    private static List<VisualElement> validElements() {
        return List.of(
                new VisualElement(
                        "node-1",
                        VisualElementType.SEMANTIC_NODE,
                        "Browser",
                        80,
                        230,
                        220,
                        116,
                        1,
                        false,
                        false),
                new VisualElement(
                        "node-2",
                        VisualElementType.SEMANTIC_NODE,
                        "Server",
                        780,
                        230,
                        220,
                        116,
                        2,
                        false,
                        false));
    }

    private static List<VisualConnection> validConnections() {
        return List.of(new VisualConnection("connection-1", "node-1", "node-2"));
    }

    private static List<VisualAnimation> validAnimations() {
        return List.of(
                new VisualAnimation(
                        "animation-1",
                        VisualAnimationTargetType.CONNECTION,
                        "connection-1",
                        VisualAnimationProperty.CONNECTION_PROGRESS,
                        500,
                        1_000));
    }

    private static void assertFailure(Runnable action, VisualExplanationErrorCode expectedCode) {
        assertThatThrownBy(action::run)
                .isInstanceOfSatisfying(
                        VisualExplanationException.class,
                        exception -> assertThat(exception.code()).isEqualTo(expectedCode));
    }
}
