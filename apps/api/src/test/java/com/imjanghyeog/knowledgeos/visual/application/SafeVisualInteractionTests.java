package com.imjanghyeog.knowledgeos.visual.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElement;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElementType;
import com.imjanghyeog.knowledgeos.visual.domain.VisualGroup;
import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;
import org.junit.jupiter.api.Test;

class SafeVisualInteractionTests {
    @Test
    void projectsOnlyVisibleExplanationAndNeverUsesPrivateIdForBlankLabels() throws Exception {
        var scene =
                new VisualScene(
                        "PRIVATE_SCENE",
                        1080,
                        1920,
                        1000,
                        List.of(
                                new VisualElement(
                                        "PRIVATE_EMPTY",
                                        VisualElementType.SHAPE,
                                        null,
                                        100,
                                        200,
                                        220,
                                        100,
                                        0,
                                        false,
                                        false,
                                        "Approved <script> as text"),
                                new VisualElement(
                                        "PRIVATE_HIDDEN",
                                        VisualElementType.SHAPE,
                                        null,
                                        100,
                                        1500,
                                        220,
                                        100,
                                        1,
                                        false,
                                        false,
                                        "SECRET_DESCRIPTION")),
                        List.of(),
                        List.of(),
                        List.of(),
                        List.of(
                                new VisualGroup(
                                        "PRIVATE_GROUP",
                                        "SECRET_GROUP",
                                        List.of("PRIVATE_HIDDEN"),
                                        false,
                                        true)));
        var projection = SafeVisualInteractions.project(scene);
        assertThat(projection).hasSize(1);
        assertThat(projection.getFirst().label()).isEqualTo("요소");
        String json = new ObjectMapper().writeValueAsString(projection);
        assertThat(json).contains("Approved").doesNotContain("PRIVATE_", "SECRET_");
    }

    @Test
    void olderSafeSceneRetainsExactSvgAndHasNoInteractiveFieldsToExecute() throws Exception {
        String legacy =
                "{\"caption\":\"old\",\"transcript\":\"old text\",\"svg\":\"<svg>old bytes</svg>\",\"motion\":null,\"contentHeight\":320}";
        var safe = new ObjectMapper().readValue(legacy, VisualPublicationModels.SafeScene.class);
        assertThat(safe.svg()).isEqualTo("<svg>old bytes</svg>");
        assertThat(safe.interactions()).isEmpty();
    }
}
