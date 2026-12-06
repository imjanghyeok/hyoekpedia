package com.imjanghyeog.knowledgeos;

import static org.assertj.core.api.Assertions.assertThat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.stream.IntStream;
import com.imjanghyeog.knowledgeos.discovery.domain.GalaxyPartition;
import org.junit.jupiter.api.Test;

class GalaxyPartitionTests {
    private List<String> nodes(int count) {
        return IntStream.range(0, count).mapToObj(i -> "star-%04d".formatted(i)).toList();
    }

    @Test
    void smallSkyIncludesEveryUnconnectedArticleWithoutForcedPagination() {
        for (int count : List.of(0, 1, 201, 250)) {
            var result = GalaxyPartition.divide(nodes(count), List.of());
            assertThat(result.regions()).hasSize(count == 0 ? 0 : 1);
            assertThat(result.regions().stream().flatMap(r -> r.members().stream()).toList())
                    .containsExactlyElementsOf(nodes(count));
            assertThat(result.routes()).isEmpty();
        }
    }

    @Test
    void separatesTwoDenseNeighborhoodsAtTheirWeakBridgeAndSelectsRealRoots() {
        var nodes = nodes(330);
        var edges = new ArrayList<GalaxyPartition.Connection>();
        // Two dense neighborhoods with one real crossing, deliberately unrelated to slug/date
        // order.
        for (int i = 0; i < 330; i++)
            for (int j = i + 1; j < 330; j++) {
                if ((i % 2) == (j % 2))
                    edges.add(new GalaxyPartition.Connection(nodes.get(i), nodes.get(j)));
            }
        edges.add(new GalaxyPartition.Connection(nodes.get(0), nodes.get(1)));
        var sky = GalaxyPartition.divide(nodes, edges);
        assertThat(sky.regions()).hasSize(2);
        assertThat(sky.regions())
                .allSatisfy(
                        r -> {
                            assertThat(r.members()).hasSize(165).contains(r.root());
                            int parity = Integer.parseInt(r.members().getFirst().substring(5)) % 2;
                            assertThat(r.members())
                                    .allSatisfy(
                                            s ->
                                                    assertThat(Integer.parseInt(s.substring(5)) % 2)
                                                            .isEqualTo(parity));
                        });
        assertThat(sky.routes()).hasSize(1);
        assertThat(sky.routes().getFirst().connections()).isEqualTo(1);
        var reversed = new ArrayList<>(nodes);
        Collections.reverse(reversed);
        Collections.reverse(edges);
        assertThat(GalaxyPartition.divide(reversed, edges)).isEqualTo(sky);
    }

    @Test
    void chainAndIsolatedStarsAreBoundedUniqueCompleteAndHaveNoInventedRoutes() {
        var nodes = nodes(811);
        var edges = new ArrayList<GalaxyPartition.Connection>();
        for (int i = 0; i < 600; i++)
            edges.add(new GalaxyPartition.Connection(nodes.get(i), nodes.get(i + 1)));
        var sky = GalaxyPartition.divide(nodes, edges);
        assertThat(sky.regions()).allSatisfy(r -> assertThat(r.members().size()).isBetween(1, 250));
        assertThat(sky.regions().stream().flatMap(r -> r.members().stream()).toList())
                .hasSize(811)
                .doesNotHaveDuplicates()
                .containsExactlyInAnyOrderElementsOf(nodes);
        for (var route : sky.routes()) assertThat(route.connections()).isPositive();
        assertThat(sky.routes().size()).isLessThan(sky.regions().size());
        assertThat(GalaxyPartition.divide(nodes(501), List.of()).routes()).isEmpty();
    }

    @Test
    void hubRemaindersShareSpaceAndRetainActualCrossGalaxyRoutes() {
        var nodes = nodes(1000);
        var edges =
                IntStream.range(1, 1000)
                        .mapToObj(
                                i -> new GalaxyPartition.Connection(nodes.getFirst(), nodes.get(i)))
                        .toList();
        var sky = GalaxyPartition.divide(nodes, edges);
        assertThat(sky.regions()).hasSize(4).allSatisfy(r -> assertThat(r.members()).hasSize(250));
        assertThat(sky.regions().stream().flatMap(r -> r.members().stream()).toList())
                .hasSize(1000)
                .doesNotHaveDuplicates()
                .containsExactlyInAnyOrderElementsOf(nodes);
        assertThat(sky.routes())
                .hasSize(3)
                .allSatisfy(r -> assertThat(r.connections()).isEqualTo(250));
    }

    @Test
    void independentPairsShareBoundedSpatialRegionsWithoutInventedRoutes() {
        var nodes = nodes(1000);
        var edges =
                IntStream.range(0, 500)
                        .mapToObj(
                                i ->
                                        new GalaxyPartition.Connection(
                                                nodes.get(i * 2), nodes.get(i * 2 + 1)))
                        .toList();
        var sky = GalaxyPartition.divide(nodes, edges);
        assertThat(sky.regions().size()).isLessThanOrEqualTo(7);
        assertThat(sky.regions()).allSatisfy(r -> assertThat(r.members().size()).isBetween(1, 250));
        assertThat(sky.regions().stream().flatMap(r -> r.members().stream()).toList())
                .hasSize(1000)
                .doesNotHaveDuplicates()
                .containsExactlyInAnyOrderElementsOf(nodes);
        assertThat(sky.routes()).isEmpty();
    }
}
