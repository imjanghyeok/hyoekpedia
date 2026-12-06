package com.imjanghyeog.knowledgeos.visual.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class VisualGroupTests {
    private final VisualElement a =
            new VisualElement(
                    "a",
                    VisualElementType.SEMANTIC_NODE,
                    "A",
                    80,
                    300,
                    220,
                    140,
                    1,
                    false,
                    false,
                    "Visible description");
    private final VisualElement b =
            new VisualElement(
                    "b",
                    VisualElementType.SEMANTIC_NODE,
                    "B",
                    740,
                    300,
                    220,
                    140,
                    2,
                    false,
                    false,
                    "Another description");

    private VisualScene scene(List<VisualGroup> groups) {
        return new VisualScene(
                "scene",
                1080,
                1920,
                8000,
                List.of(a, b),
                List.of(new VisualConnection("edge", "a", "b", "request")),
                List.of(),
                List.of(),
                groups);
    }

    @Test
    void hiddenGroupConcealsAllMembersWithoutChangingOriginalObjects() {
        var scene =
                scene(List.of(new VisualGroup("group", "Private name", List.of("a"), false, true)));
        assertThat(scene.visibleElements()).containsExactly(b);
        assertThat(scene.elements()).containsExactly(a, b);
    }

    @Test
    void rejectsDanglingOverlappingAndDuplicateGroupIdentity() {
        for (var groups :
                List.of(
                        List.of(new VisualGroup("group", "", List.of("missing"), false, false)),
                        List.of(
                                new VisualGroup("first", "", List.of("a"), false, false),
                                new VisualGroup("second", "", List.of("a"), false, false)),
                        List.of(new VisualGroup("a", "", List.of("b"), false, false)))) {
            assertThatThrownBy(
                            () ->
                                    new VisualExplanationProject(
                                            1, UUID.randomUUID(), List.of(scene(groups))))
                    .isInstanceOf(VisualExplanationException.class);
        }
    }

    @Test
    void enforcesMembershipAndPlainTextBoundsIncludingXmlCharacters() {
        assertThatThrownBy(() -> new VisualGroup("g", "", List.of("a", "a"), false, false))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> new VisualGroup("g", "x".repeat(101), List.of("a"), false, false))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> new VisualConnection("e", "a", "b", "x".repeat(81)))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(
                        () ->
                                new VisualElement(
                                        "e",
                                        VisualElementType.SHAPE,
                                        null,
                                        0,
                                        0,
                                        50,
                                        50,
                                        0,
                                        false,
                                        false,
                                        "x".repeat(501)))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> new VisualGroup("g", "\u0000", List.of("a"), false, false))
                .isInstanceOf(VisualExplanationException.class);
        assertThatThrownBy(() -> new VisualConnection("e", "a", "b", "\ud800"))
                .isInstanceOf(VisualExplanationException.class);
    }

    @Test
    void missingOptionalFieldsInHistoricalJsonReadWithOriginalGraph() throws Exception {
        String legacy =
                """
                {"schemaVersion":1,"id":"00000000-0000-0000-0000-000000000001","scenes":[
                {"id":"old","width":1080,"height":1920,"durationMillis":1000,"elements":[
                {"id":"n","type":"SHAPE","content":null,"x":100,"y":100,"width":100,"height":100,"layer":0,"locked":false,"hidden":false}],
                "connections":[],"animations":[]}]}
                """;
        var project = new ObjectMapper().readValue(legacy, VisualExplanationProject.class);
        assertThat(project.scenes().getFirst().groups()).isEmpty();
        assertThat(project.scenes().getFirst().visibleElements())
                .containsExactlyElementsOf(project.scenes().getFirst().elements());
        assertThat(project.scenes().getFirst().elements().getFirst().explanation()).isNull();
    }
}
