package com.imjanghyeog.knowledgeos.visual.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.imjanghyeog.knowledgeos.visual.domain.VisualSimulation;
import org.junit.jupiter.api.Test;

class SimulationRendererTests {
    @Test
    void allKindsFitMinimumViewportAndOnlyApplicationSvgContainsEscapedTitles() {
        for (var kind : VisualSimulation.Kind.values()) {
            var original = SimulationFixtures.simulation(kind);
            var input =
                    new VisualSimulation(
                            "PRIVATE_RENDERER_ID",
                            kind,
                            0,
                            0,
                            800,
                            480,
                            "<script>한글 & Latin</script>",
                            "PRIVATE_CONDITION",
                            false,
                            false,
                            original.input());
            var preview = SimulationRenderer.preview(input);
            assertThat(preview.svg())
                    .contains("&lt;script&gt;", "&amp;", "width=\"800\"", "height=\"480\"");
            assertThat(preview.svg())
                    .doesNotContain(
                            "<script>",
                            "PRIVATE_RENDERER_ID",
                            "PRIVATE_CONDITION",
                            "onload=",
                            "href=");
            assertThat(preview.simulation().trace().frames()).isNotEmpty();
            if (kind == VisualSimulation.Kind.CONSISTENT_HASHING) {
                assertThat(preview.svg()).contains(">S0</text>", ">S3</text>", "#c5a1f3");
            }
        }
    }
}
