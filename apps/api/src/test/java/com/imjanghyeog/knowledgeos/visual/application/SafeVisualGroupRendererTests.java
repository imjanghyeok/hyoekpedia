package com.imjanghyeog.knowledgeos.visual.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import com.imjanghyeog.knowledgeos.visual.domain.VisualConnection;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElement;
import com.imjanghyeog.knowledgeos.visual.domain.VisualElementType;
import com.imjanghyeog.knowledgeos.visual.domain.VisualGroup;
import com.imjanghyeog.knowledgeos.visual.domain.VisualScene;
import org.junit.jupiter.api.Test;

class SafeVisualGroupRendererTests {
    @Test
    void rendersApprovedGroupAndRelationTextWithoutHiddenLabelsOrPrivateIds() {
        var elements =
                List.of(
                        new VisualElement(
                                "PRIVATE_A",
                                VisualElementType.SEMANTIC_NODE,
                                "Visible A",
                                80,
                                300,
                                220,
                                140,
                                1,
                                false,
                                false),
                        new VisualElement(
                                "PRIVATE_B",
                                VisualElementType.SEMANTIC_NODE,
                                "Visible B",
                                740,
                                300,
                                220,
                                140,
                                2,
                                false,
                                false),
                        new VisualElement(
                                "PRIVATE_SECRET",
                                VisualElementType.SEMANTIC_NODE,
                                "SECRET_BODY",
                                500,
                                1700,
                                220,
                                140,
                                3,
                                false,
                                false));
        var scene =
                new VisualScene(
                        "PRIVATE_SCENE",
                        1080,
                        1920,
                        1000,
                        elements,
                        List.of(
                                new VisualConnection(
                                        "PRIVATE_EDGE", "PRIVATE_A", "PRIVATE_B", "<tag> &"),
                                new VisualConnection(
                                        "PRIVATE_SECRET_EDGE",
                                        "PRIVATE_B",
                                        "PRIVATE_SECRET",
                                        "SECRET_RELATION")),
                        List.of(),
                        List.of(),
                        List.of(
                                new VisualGroup(
                                        "PRIVATE_GROUP",
                                        "Group & <tag>",
                                        List.of("PRIVATE_A", "PRIVATE_B"),
                                        false,
                                        false),
                                new VisualGroup(
                                        "PRIVATE_HIDDEN_GROUP",
                                        "SECRET_GROUP_NAME",
                                        List.of("PRIVATE_SECRET"),
                                        false,
                                        true)));
        String svg = new SafeVisualSvgRenderer().render(scene);
        assertThat(svg)
                .contains("Group &amp; &lt;tag&gt;", "&lt;tag&gt; &amp;")
                .doesNotContain("PRIVATE_", "SECRET_", "<tag>");
        assertThat(SafeVisualLayout.contentHeight(scene)).isEqualTo(484);
        assertThat(svg).isEqualTo(new SafeVisualSvgRenderer().render(scene));
    }
}
